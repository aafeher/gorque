import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { api } from '@/api/client';
import { useMapStore } from '@/stores/mapStore';
import { seriesPoints } from '@/components/charts/chartSeries';
import { chartTitle, metricName } from '@/i18n';

// Used when the server's chart settings cannot be loaded: the first chart the server sends.
const FALLBACK_CHARTS = [
  {
    id: 1,
    title: 'Speeds',
    type: 'line',
    variables: [
      { key: 'kd', name: 'Speed (OBD)', unit: 'km/h' },
      { key: 'kff1001', name: 'Speed (GPS)', unit: 'km/h' },
      { key: 'kff1237', name: 'GPS vs OBD Speed difference', unit: 'km/h' },
    ],
  },
];

export const useChartStore = defineStore('chart', () => {
  const chartData = ref({});
  const initialized = ref(false);
  const loading = ref(false);
  const error = ref(null);
  const chartConfigurations = ref(FALLBACK_CHARTS);
  const currentDeviceId = ref(null);
  const currentSessionId = ref(null);
  const configLoading = ref(false);
  // Without its chart settings the page still shows the speed chart (FALLBACK_CHARTS).
  const configError = ref(null);
  // The chart settings are the same for every route: loaded once, again only after a failure.
  const configLoaded = ref(false);

  // The time of every reading of the route (epoch ms, oldest first): where the shared cursor
  // can stop.
  const times = computed(() =>
    Object.keys(chartData.value)
      .map((time) => new Date(time).getTime())
      .filter(Number.isFinite)
      .sort((a, b) => a - b)
  );

  // Each chart with its series: { id, title, type, series: [{ key, name, unit, data }] }. The
  // server's English names, in the language on show where there is a name for them.
  const allChartSeries = computed(() =>
    chartConfigurations.value.map((chart) => ({
      id: chart.id,
      title: chartTitle(chart.title),
      type: chart.type || 'line',
      series: (chart.variables || []).map((variable) => ({
        key: variable.key,
        name: metricName(variable.key, variable.name),
        unit: variable.unit || '',
        data: seriesPoints(chartData.value, variable.key),
      })),
    }))
  );

  async function fetchChartConfigurations() {
    if (configLoaded.value) return;
    configLoading.value = true;
    configError.value = null;
    try {
      const data = await api.getConfiguration();
      const charts = data?.configuration?.charts;
      if (Array.isArray(charts) && charts.length) {
        chartConfigurations.value = charts;
        configLoaded.value = true;
      } else {
        chartConfigurations.value = FALLBACK_CHARTS;
      }
    } catch (err) {
      configError.value = err;
      chartConfigurations.value = FALLBACK_CHARTS;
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
    allChartSeries,
    times,
    chartConfigurations,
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
