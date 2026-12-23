import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { api } from '@/api/client';
import { useMapStore } from '@/stores/mapStore';
import { useLayoutStore } from '@/stores/layoutStore';
import { seriesPoints } from '@/components/charts/chartSeries';
import { panelLoad } from './routeLoad.js';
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

export const useChartStore = defineStore('chart', () => {
  // The route's records, as far as they are in: mapStore loads them a piece at a time (R14).
  const mapStore = useMapStore();
  const chartData = computed(() => mapStore.dataMap.data);
  // The records the tiles were worked out from (track and speeds), for the picked stretch's
  // figures to agree with them.
  const summaryData = computed(() => mapStore.summaryData || {});
  const currentDeviceId = computed(() => mapStore.currentDeviceId);
  const currentSessionId = computed(() => mapStore.currentSessionId);
  // Until the route's fields are known; after that each chart says how far its readings are.
  const initialized = computed(() => mapStore.initialized);
  const error = computed(() => (mapStore.initialized ? null : mapStore.error));
  const loading = computed(
    () => !!mapStore.currentSessionId && !mapStore.initialized && !mapStore.error
  );
  // Every metric the server knows: { key, name, unit }, its names in English.
  const metricList = ref(BUILTIN_METRICS);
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
  // Known before the readings come (GET /data/fields).
  const presentKeys = computed(() => new Set(mapStore.fieldKeys));
  const available = computed(() => {
    const collator = new Intl.Collator(locale.value);
    return [...catalogue.value.values()]
      .filter((metric) => presentKeys.value.has(metric.key))
      .sort((a, b) => collator.compare(a.name, b.name));
  });

  // Each metric's points, worked out when a chart first asks for them and again only when
  // more of its readings came, so a chart that is in is not drawn again as the others come.
  const pointsCache = new Map();
  function pointsOf(key) {
    const rows = chartData.value;
    const route = mapStore.counts;
    const count = mapStore.points[key] || 0;
    const hit = pointsCache.get(key);
    if (hit && hit.route === route && hit.count === count) return hit.data;
    const data = seriesPoints(rows, key);
    pointsCache.set(key, { route, count, data });
    return data;
  }

  // The panels of the layout on show, each with its series and how far their readings are:
  // { id, series: [{ key, name, unit, data }], load: routeLoad.js panelLoad() }. A panel that
  // did not change is the same object as before.
  const layout = useLayoutStore();
  let shownPanels = new Map();
  const sameSeries = (a, b) =>
    a.length === b.length &&
    a.every(
      (s, i) =>
        s.key === b[i].key &&
        s.name === b[i].name &&
        s.unit === b[i].unit &&
        s.data === b[i].data &&
        s.present === b[i].present
    );
  const sameLoad = (a, b) =>
    a.state === b.state && a.loaded === b.loaded && a.total === b.total && a.place === b.place;
  const panelSeries = computed(() => {
    const state = mapStore.loadState;
    const next = new Map();
    const list = layout.panels.map((panel) => {
      // present: the route has readings of it, in or still on their way.
      const series = panel.metrics.map((key) => ({
        ...metricOf(key),
        data: pointsOf(key),
        present: presentKeys.value.has(key),
      }));
      const load = panelLoad(panel.metrics, state);
      const before = shownPanels.get(panel.id);
      const value =
        before && sameSeries(before.series, series) && sameLoad(before.load, load)
          ? before
          : { id: panel.id, series, load };
      next.set(panel.id, value);
      return value;
    });
    shownPanels = next;
    return list;
  });
  // The charts' metrics are loaded in their order, after the route's track and speeds.
  watch(
    () => layout.panels.map((panel) => ({ id: panel.id, keys: panel.metrics })),
    (panels) => mapStore.want(panels),
    { immediate: true, deep: true }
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

  // Shows a route's charts: the metric list (once) and the route's records, a piece at a
  // time.
  function fetchChartData(deviceId, sessionId) {
    fetchChartConfigurations();
    mapStore.openRoute(deviceId, sessionId);
  }

  return {
    chartData,
    summaryData,
    panelSeries,
    available,
    presentKeys,
    catalogue,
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
