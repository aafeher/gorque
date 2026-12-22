import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '@/api/client';

export const useMapStore = defineStore('map', () => {
  const dataMap = ref({ center: [0.0, 0.0], coords: [], data: {} });
  const initialized = ref(false);
  const loading = ref(false);
  // The failed request's error (ApiError, or the fetch error when there was no answer);
  // describeError() words it for the page.
  const error = ref(null);

  const currentDeviceId = ref(null);
  const currentSessionId = ref(null);

  // The route being fetched: the map and the route summary ask for the same one at the same
  // time and share one request; an answer for a route no longer wanted is dropped.
  let pending = null;
  let pendingKey = null;

  function fetchMapData(deviceId, sessionId) {
    if (
      initialized.value &&
      currentDeviceId.value === deviceId &&
      currentSessionId.value === sessionId &&
      Object.keys(dataMap.value.data).length > 0
    ) {
      // Already here. A failure of another route asked for meanwhile is no longer news.
      error.value = null;
      return Promise.resolve();
    }
    const key = `${deviceId}/${sessionId}`;
    if (pending && pendingKey === key) return pending;

    pendingKey = key;
    loading.value = true;
    error.value = null;
    pending = (async () => {
      try {
        const data = await api.getSessionData(deviceId, sessionId);
        if (pendingKey !== key) return;
        dataMap.value = data;
        currentDeviceId.value = deviceId;
        currentSessionId.value = sessionId;
        initialized.value = true;
      } catch (err) {
        if (pendingKey !== key) return;
        error.value = err;
      } finally {
        if (pendingKey === key) {
          loading.value = false;
          pending = null;
          pendingKey = null;
        }
      }
    })();
    return pending;
  }

  function resetState() {
    pending = null;
    pendingKey = null;
    loading.value = false;
    dataMap.value = { center: [0.0, 0.0], coords: [], data: {} };
    initialized.value = false;
    error.value = null;
    currentDeviceId.value = null;
    currentSessionId.value = null;
  }

  return {
    dataMap,
    initialized,
    loading,
    error,
    fetchMapData,
    resetState,
    currentDeviceId,
    currentSessionId,
  };
});
