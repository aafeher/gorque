import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { api } from '@/api/client';
import { useMapStore } from '@/stores/mapStore';
import { useLayoutStore } from '@/stores/layoutStore';
import { seriesPoints } from '@/components/charts/chartSeries';
import { locale } from '@/i18n/locale';
import { metricName } from '@/i18n';

// The metrics of the ready-made layouts (layouts.js PRESETS) as the server names them, for
// when its list of metrics cannot be loaded: those layouts still work then.
export const BUILTIN_METRICS = [
  { key: 'kd', name: 'Speed (OBD)', unit: 'km/h' },
  { key: 'kff1001', name: 'Speed (GPS)', unit: 'km/h' },
  { key: 'k4', name: 'Engine Load', unit: '%' },
  { key: 'kc', name: 'Engine RPM', unit: 'rpm' },
  { key: 'k5', name: 'Engine Coolant Temperature', unit: '°C' },
  { key: 'k11', name: 'Throttle Position(Manifold)', unit: '%' },
  { key: 'kf', name: 'Intake Air Temperature', unit: '°C' },
  { key: 'k10', name: 'Mass Air Flow Rate', unit: 'g/s' },
  { key: 'kff125d', name: 'Fuel flow rate/hour', unit: 'l/hr' },
  { key: 'kff1207', name: 'Litres Per 100 Kilometer (Instant)', unit: 'l/100km' },
  { key: 'kff1208', name: 'Trip average Litres/100 KM', unit: 'l/100km' },
  { key: 'k6', name: 'Fuel Trim Bank 1 Short Term', unit: '%' },
  { key: 'k7', name: 'Fuel Trim Bank 1 Long Term', unit: '%' },
  { key: 'kff126b', name: 'Fuel Remaining (Calculated from vehicle profile)', unit: '%' },
];

// Torque writes some names without a space before the bracket: "Engine Load(Absolute)".
export const tidyName = (name) => String(name || '').replace(/(\S)\(/g, '$1 (');

// A reading the charts can draw: a number.
const isReading = (value) => value !== null && value !== '' && Number.isFinite(Number(value));

export const useChartStore = defineStore('chart', () => {
  const chartData = ref({});
  const initialized = ref(false);
  const loading = ref(false);
  const error = ref(null);
  // Every metric the server knows: { key, name, unit }, its names in English.
  const metricList = ref(BUILTIN_METRICS);
  const currentDeviceId = ref(null);
  const currentSessionId = ref(null);
  const configLoading = ref(false);
  // Without the server's list the charts know the ready-made layouts' metrics only.
  const configError = ref(null);
  // The list is the same for every route: loaded once, again only after a failure.
  const configLoaded = ref(false);

  // The time of every reading of the route (epoch ms, oldest first): where the shared cursor
  // can stop.
  const times = computed(() =>
    Object.keys(chartData.value)
      .map((time) => new Date(time).getTime())
      .filter(Number.isFinite)
      .sort((a, b) => a - b)
  );

  // The metrics by key, named in the language on show where there is a name for them (else
  // the server's English one). A key the list lacks is named by itself.
  const catalogue = computed(() => {
    const byKey = new Map();
    for (const metric of metricList.value) {
      if (!metric?.key) continue;
      byKey.set(metric.key, {
        key: metric.key,
        name: metricName(metric.key, tidyName(metric.name || metric.key)),
        unit: metric.unit || '',
      });
    }
    return byKey;
  });
  const metricOf = (key) => catalogue.value.get(key) || { key, name: key, unit: '' };
  const unitOf = (key) => metricOf(key).unit;

  // The metrics with a reading somewhere on this route, by name: what "+ metric" offers.
  const presentKeys = computed(() => {
    const keys = new Set();
    for (const row of Object.values(chartData.value)) {
      for (const key in row) if (!keys.has(key) && isReading(row[key])) keys.add(key);
    }
    return keys;
  });
  const available = computed(() => {
    const collator = new Intl.Collator(locale.value);
    return [...catalogue.value.values()]
      .filter((metric) => presentKeys.value.has(metric.key))
      .sort((a, b) => collator.compare(a.name, b.name));
  });

  // Each metric's points, worked out once a route, when a chart first asks for them.
  const pointsOf = computed(() => {
    const rows = chartData.value;
    const cache = new Map();
    return (key) => {
      if (!cache.has(key)) cache.set(key, seriesPoints(rows, key));
      return cache.get(key);
    };
  });

  // The panels of the layout on show, each with its series: { id, series: [{ key, name,
  // unit, data }] }.
  const layout = useLayoutStore();
  const panelSeries = computed(() =>
    layout.panels.map((panel) => ({
      id: panel.id,
      series: panel.metrics.map((key) => ({ ...metricOf(key), data: pointsOf.value(key) })),
    }))
  );

  async function fetchChartConfigurations() {
    if (configLoaded.value) return;
    configLoading.value = true;
    configError.value = null;
    try {
      const data = await api.getConfiguration();
      const metrics = data?.configuration?.metrics;
      if (Array.isArray(metrics) && metrics.length) {
        metricList.value = metrics;
        configLoaded.value = true;
      } else {
        throw new Error('The server sent no metrics');
      }
    } catch (err) {
      configError.value = err;
    } finally {
      configLoading.value = false;
    }
  }

  // The newest request; an older one that finishes later changes nothing.
  let latestRequest = 0;

  async function fetchChartData(deviceId, sessionId) {
    if (
      initialized.value &&
      currentDeviceId.value === deviceId &&
      currentSessionId.value === sessionId
    ) {
      return;
    }

    const request = ++latestRequest;
    loading.value = true;
    error.value = null;

    try {
      // The route's records come from the map store: the map, the summary tiles and the
      // charts all use one download. The chart settings come at the same time.
      const mapStore = useMapStore();
      await Promise.all([fetchChartConfigurations(), mapStore.fetchMapData(deviceId, sessionId)]);
      if (request !== latestRequest) return;
      if (mapStore.currentDeviceId !== deviceId || mapStore.currentSessionId !== sessionId) {
        throw mapStore.error || new Error('Could not load the route data');
      }

      chartData.value = mapStore.dataMap?.data || {};
      currentDeviceId.value = deviceId;
      currentSessionId.value = sessionId;
      initialized.value = true;
    } catch (err) {
      if (request !== latestRequest) return;
      error.value = err;
    } finally {
      if (request === latestRequest) loading.value = false;
    }
  }

  return {
    chartData,
    panelSeries,
    available,
    presentKeys,
    metricOf,
    unitOf,
    times,
    initialized,
    loading,
    error,
    configLoading,
    configError,
    configLoaded,
    fetchChartData,
    fetchChartConfigurations,
    currentDeviceId,
    currentSessionId,
  };
});
