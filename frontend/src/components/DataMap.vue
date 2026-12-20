<script setup>
  import { ref, watch, onUnmounted } from 'vue';
  import { CircleAlert, LoaderCircle, Map as MapIcon } from '@lucide/vue';
  import { useMapStore } from '@/stores/mapStore';
  import { useTheme } from '@/composables/useTheme';
  import {
    ROUTE_SOURCE,
    applyPalette,
    buildMapStyle,
    readMapPalette,
    routeLayers,
  } from '@/components/map/mapStyle';
  import { speedRoute } from '@/components/map/routeSpeed';
  import SpeedLegend from '@/components/map/SpeedLegend.vue';
  import maplibregl from 'maplibre-gl';
  import 'maplibre-gl/dist/maplibre-gl.css';

  const props = defineProps({
    selectedDeviceId: {
      type: [String, null],
      default: null,
    },
    selectedSessionId: {
      type: [Number, String],
      required: null,
    },
  });

  const mapStore = useMapStore();
  const { isDark } = useTheme();

  const mapContainer = ref(null);
  const mapInstance = ref(null);
  let mapLoaded = false;
  // What the route on the map shows: the legend reads it. Null until a route is drawn.
  const drawn = ref(null);

  // After the DOM update, so the container is there for the first route.
  watch(
    () => [props.selectedDeviceId, props.selectedSessionId],
    async () => {
      if (!props.selectedDeviceId || !props.selectedSessionId) return;
      await mapStore.fetchMapData(props.selectedDeviceId, props.selectedSessionId);
      // A newer route is loading, or this one has nothing to draw.
      if (mapStore.loading || !Object.keys(mapStore.dataMap.data).length) return;
      if (mapInstance.value) {
        updateMap();
      } else {
        initMap();
      }
    },
    { immediate: true, flush: 'post' }
  );

  // The base map and the route follow the theme; the tokens are read after <html> has
  // switched its class.
  watch(
    isDark,
    () => {
      if (mapInstance.value && mapLoaded) applyPalette(mapInstance.value, readMapPalette());
    },
    { flush: 'post' }
  );

  onUnmounted(() => {
    if (mapInstance.value) {
      mapInstance.value.remove();
      mapInstance.value = null;
    }
  });

  function initMap() {
    if (!mapContainer.value || mapInstance.value) return;

    const center = mapStore.dataMap.center?.length ? mapStore.dataMap.center : [0, 0];

    mapLoaded = false;
    mapInstance.value = new maplibregl.Map({
      container: mapContainer.value,
      style: buildMapStyle(readMapPalette()),
      center: [center[1], center[0]],
      zoom: 12,
      // Without "compact": one line on wide maps; on maps up to 640 px an "i" that starts
      // open and folds at the first drag.
      attributionControl: {},
    });

    mapInstance.value.addControl(new maplibregl.NavigationControl());
    // Bottom right, over the attribution: the speed legend takes the bottom left.
    mapInstance.value.addControl(new maplibregl.ScaleControl(), 'bottom-right');

    mapInstance.value.on('load', () => {
      mapLoaded = true;
      // The theme may have changed while the map was loading.
      applyPalette(mapInstance.value, readMapPalette());
      updateMap();
    });
  }

  function updateMap() {
    const map = mapInstance.value;
    if (!map || !mapLoaded || !Object.keys(mapStore.dataMap.data || {}).length) return;

    const shown = speedRoute(mapStore.dataMap.data);
    if (!shown.points.length) {
      console.warn('There are no coordinates to render on the map.');
      drawn.value = null;
      return;
    }

    if (map.getSource(ROUTE_SOURCE)) {
      map.getSource(ROUTE_SOURCE).setData(shown.route);
    } else {
      map.addSource(ROUTE_SOURCE, { type: 'geojson', data: shown.route });
      for (const layer of routeLayers(readMapPalette())) map.addLayer(layer);
    }
    drawn.value = {
      // A single fix is a point without a line: nothing for the legend to explain.
      source: shown.route.features.length ? shown.source : null,
      hasUnknown: shown.hasUnknown,
      hasGap: shown.hasGap,
    };

    addRouteMarkers(shown.points);
    fitMapToData(shown.points);
  }

  function addRouteMarkers(coordinates) {
    if (!coordinates || coordinates.length === 0) return;

    removeExistingMarkers();

    new maplibregl.Marker({ color: '#00ff00' })
      .setLngLat(coordinates[0])
      .setPopup(new maplibregl.Popup().setHTML('<h3>Start</h3>'))
      .addTo(mapInstance.value);

    new maplibregl.Marker({ color: '#ff0000' })
      .setLngLat(coordinates[coordinates.length - 1])
      .setPopup(new maplibregl.Popup().setHTML('<h3>End</h3>'))
      .addTo(mapInstance.value);
  }

  function removeExistingMarkers() {
    if (mapContainer.value) {
      const markers = mapContainer.value.querySelectorAll('.maplibregl-marker');
      markers.forEach((marker) => {
        marker.remove();
      });
    }
  }

  function fitMapToData(points) {
    if (!mapInstance.value || !points.length) return;

    const bounds = new maplibregl.LngLatBounds();
    points.forEach((point) => bounds.extend(point));

    mapInstance.value.fitBounds(bounds, {
      padding: 50,
      maxZoom: 15,
    });
  }
</script>

<template>
  <!-- Sized by the page (the parent gives the height). -->
  <div class="relative h-full w-full">
    <div
      v-if="mapStore.loading"
      class="absolute inset-0 flex items-center justify-center bg-surface/80 z-10"
    >
      <div class="text-center p-4">
        <LoaderCircle class="inline-block animate-spin h-8 w-8 text-accent" aria-hidden="true" />
        <p class="mt-2 text-muted">Loading map data ...</p>
      </div>
    </div>

    <div
      v-else-if="mapStore.error"
      class="absolute inset-0 flex items-center justify-center bg-surface z-10"
    >
      <div class="text-center p-4 text-danger">
        <CircleAlert class="h-10 w-10 mx-auto text-danger" aria-hidden="true" />
        <p class="mt-2">{{ mapStore.error }}</p>
      </div>
    </div>

    <div
      v-else-if="!mapStore.initialized || Object.keys(mapStore.dataMap.data).length === 0"
      class="absolute inset-0 flex items-center justify-center bg-surface z-10"
    >
      <div class="text-center p-4 text-subtle">
        <MapIcon class="h-10 w-10 mx-auto text-faint" aria-hidden="true" />
        <p class="mt-2">There are no data to render map.</p>
      </div>
    </div>

    <div
      ref="mapContainer"
      class="gq-map absolute inset-0"
      :class="{
        'opacity-0':
          mapStore.loading ||
          mapStore.error ||
          !mapStore.initialized ||
          Object.keys(mapStore.dataMap.data).length === 0,
      }"
    ></div>

    <SpeedLegend
      v-if="drawn?.source && !mapStore.loading && !mapStore.error"
      :source="drawn.source"
      :has-unknown="drawn.hasUnknown"
      :has-gap="drawn.hasGap"
      class="absolute left-2 top-2 z-[3] md:bottom-2 md:top-auto"
    />
  </div>
</template>

<style>
  /* MapLibre's controls in the theme's colours (5.3 replaces them). */
  .gq-map {
    background: rgb(var(--color-map-land));
    font-family: var(--font-sans);
  }
  .gq-map .maplibregl-ctrl-group {
    background: rgb(var(--color-surface));
    border: 1px solid rgb(var(--color-line));
    border-radius: var(--radius);
    box-shadow: none;
  }
  .gq-map .maplibregl-ctrl-group button + button {
    border-top-color: rgb(var(--color-line));
  }
  .gq-map .maplibregl-ctrl-group button:not(:disabled):hover {
    background: rgb(var(--color-raised));
  }
  .gq-map .maplibregl-ctrl.maplibregl-ctrl-attrib,
  .gq-map .maplibregl-ctrl-attrib.maplibregl-compact {
    background: rgb(var(--color-surface) / 0.85);
    color: rgb(var(--color-muted));
  }
  .gq-map .maplibregl-ctrl-attrib a {
    color: rgb(var(--color-muted));
  }
  .gq-map .maplibregl-ctrl-attrib a:hover {
    color: rgb(var(--color-fg));
  }
  .gq-map .maplibregl-ctrl-attrib-button {
    background-color: rgb(var(--color-surface) / 0.85);
  }
  .gq-map .maplibregl-ctrl-scale {
    background: rgb(var(--color-surface) / 0.8);
    border-color: rgb(var(--color-muted));
    color: rgb(var(--color-fg-secondary));
  }
  /* The control icons are dark SVGs: light them up on the dark theme. */
  .dark .gq-map .maplibregl-ctrl-icon,
  .dark .gq-map .maplibregl-ctrl-attrib-button {
    filter: invert(0.85);
  }
  /* Inverted too: white here ends up close to the dark surface. */
  .dark .gq-map .maplibregl-ctrl-attrib-button {
    background-color: rgb(255 255 255 / 0.85);
  }
</style>
