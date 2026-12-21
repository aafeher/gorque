<script setup>
  import { nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
  import { CircleAlert, LoaderCircle, Map as MapIcon } from '@lucide/vue';
  import { useMapStore } from '@/stores/mapStore';
  import { useTheme } from '@/composables/useTheme';
  import {
    DIMMED,
    RANGE,
    RANGE_SOURCE,
    ROUTE_SOURCE,
    applyPalette,
    buildMapStyle,
    readMapPalette,
    routeLayers,
  } from '@/components/map/mapStyle';
  import { speedRoute, trackAt } from '@/components/map/routeSpeed';
  import { useCursorStore } from '@/stores/cursorStore';
  import { useRangeStore } from '@/stores/rangeStore';
  import { rowsBetween } from '@/components/routes/routeRange';
  import SpeedLegend from '@/components/map/SpeedLegend.vue';
  import MapControls from '@/components/map/MapControls.vue';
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
  const cursor = useCursorStore();
  const rangeStore = useRangeStore();

  const root = ref(null);
  const mapContainer = ref(null);
  // Shallow: Vue must not wrap the MapLibre map in a reactive proxy.
  const mapInstance = shallowRef(null);
  let mapLoaded = false;
  // What the route on the map shows: the legend reads it. Null until a route is drawn.
  const drawn = ref(null);
  // The route's points, for "Show the whole route", and its start and end markers.
  let routePoints = [];
  let markers = [];
  // The fixes with their times, for the shared cursor (6.2).
  let track = [];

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
      if (!mapInstance.value || !mapLoaded) return;
      applyPalette(mapInstance.value, readMapPalette());
      showRange(false); // the palette brings the full opacity back
    },
    { flush: 'post' }
  );

  // Full screen: the browser's own where it can do it for an element; otherwise (iPhone
  // Safari) the map covers the window, and Escape or the button brings it back.
  const fullscreen = ref(false);
  const coversWindow = ref(false);

  function onFullscreenChange() {
    fullscreen.value = !!root.value && document.fullscreenElement === root.value;
    resizeSoon();
  }
  function onKeydown(event) {
    if (event.key === 'Escape' && coversWindow.value) setCoversWindow(false);
  }
  function setCoversWindow(on) {
    coversWindow.value = on;
    fullscreen.value = on;
    document.body.style.overflow = on ? 'hidden' : '';
    if (on) window.addEventListener('keydown', onKeydown);
    else window.removeEventListener('keydown', onKeydown);
    resizeSoon();
  }
  async function toggleFullscreen() {
    if (coversWindow.value) return setCoversWindow(false);
    if (document.fullscreenElement) return document.exitFullscreen();
    if (document.fullscreenEnabled && root.value?.requestFullscreen) {
      try {
        await root.value.requestFullscreen();
        return;
      } catch {
        // Refused (no user gesture, iframe policy): cover the window instead.
      }
    }
    setCoversWindow(true);
  }
  function resizeSoon() {
    nextTick(() => mapInstance.value?.resize());
  }

  onMounted(() => document.addEventListener('fullscreenchange', onFullscreenChange));
  onUnmounted(() => {
    clearTimeout(panFit);
    document.removeEventListener('fullscreenchange', onFullscreenChange);
    cancelAnimationFrame(hoverFrame);
    cursor.hide('map');
    cursorMarker?.remove();
    if (coversWindow.value) setCoversWindow(false);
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

    // Zoom, fit and full screen are MapControls; the speed legend takes the bottom left, so
    // the scale goes bottom right, over the attribution.
    mapInstance.value.addControl(new maplibregl.ScaleControl(), 'bottom-right');

    mapInstance.value.on('mousemove', onMapPointer);
    mapInstance.value.on('click', onMapPointer);
    mapInstance.value.on('mouseout', onMapLeave);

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
      map.addSource(RANGE_SOURCE, { type: 'geojson', data: NO_FEATURES });
      for (const layer of routeLayers(readMapPalette(), RANGE)) map.addLayer(layer);
    }
    drawn.value = {
      // A single fix is a point without a line: nothing for the legend to explain.
      source: shown.route.features.length ? shown.source : null,
      hasUnknown: shown.hasUnknown,
      hasGap: shown.hasGap,
    };

    routePoints = shown.points;
    track = shown.track;
    addRouteMarkers(shown);
    updateCursor();
    showRange(false);
    fitRoute(false);
  }

  // The stretch picked on a chart (6.3): drawn on top in full, the rest of the route dimmed,
  // and the map moved to it (not while it is dragged along on a chart). Without one, the
  // whole route again.
  const NO_FEATURES = { type: 'FeatureCollection', features: [] };
  const FULL_OPACITY = Object.fromEntries(
    routeLayers({}).map((layer) => [layer.id, layer.paint['line-opacity'] ?? 1])
  );
  function showRange(move) {
    const map = mapInstance.value;
    if (!map || !mapLoaded || !map.getSource(RANGE_SOURCE)) return;
    const range = rangeStore.range;
    const picked = range
      ? speedRoute(rowsBetween(mapStore.dataMap.data, range.from, range.to))
      : null;
    const on = !!picked?.route.features.length;
    map.getSource(RANGE_SOURCE).setData(on ? picked.route : NO_FEATURES);
    for (const [id, dimmed] of Object.entries(DIMMED)) {
      map.setPaintProperty(id, 'line-opacity', range ? dimmed : FULL_OPACITY[id]);
    }
    if (!move) return;
    if (picked?.points.length) fitPoints(picked.points, true);
    else if (!range) fitRoute(true);
  }
  // While a stretch is dragged along on a chart the map stays put, and follows once the
  // dragging stops.
  const PAN_SETTLE_MS = 500;
  let panFit = 0;
  watch(
    () => rangeStore.range,
    (range) => {
      clearTimeout(panFit);
      const panning = range?.how === 'pan';
      showRange(!panning);
      if (panning) panFit = setTimeout(() => showRange(true), PAN_SETTLE_MS);
    }
  );

  // The shared cursor (6.2): where the car was at the moment picked on a chart or here, with
  // the time and the speed the route is coloured by.
  const clockSeconds = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  let cursorMarker = null;
  let cursorLabel = null;
  let cursorOnMap = false;

  function updateCursor() {
    const map = mapInstance.value;
    const at = map && cursor.time !== null ? trackAt(track, cursor.time) : null;
    if (!at) {
      cursorMarker?.remove();
      cursorOnMap = false;
      return;
    }
    if (!cursorMarker) {
      const element = document.createElement('div');
      element.className = 'gq-cursor';
      element.dataset.marker = 'cursor';
      element.setAttribute('aria-hidden', 'true');
      cursorLabel = document.createElement('span');
      cursorLabel.className = 'gq-cursor-label';
      element.append(cursorLabel);
      cursorMarker = new maplibregl.Marker({ element });
    }
    const speed = at.kmh === null ? '' : ` · ${Math.round(at.kmh)} km/h`;
    cursorLabel.textContent = clockSeconds.format(cursor.time) + speed;
    cursorMarker.setLngLat(at.lngLat);
    if (!cursorOnMap) {
      cursorMarker.addTo(map);
      cursorOnMap = true;
    }
    // The label goes left of the mark near the right edge.
    const x = map.project(at.lngLat).x;
    cursorMarker
      .getElement()
      .classList.toggle('gq-cursor-flip', x > map.getContainer().clientWidth - 150);
  }
  watch(() => cursor.time, updateCursor);

  // Hovering the route (or tapping it) picks the moment of the nearest point of it.
  const HIT_PX = 12;
  let hoverFrame = 0;
  let hoverPoint = null;
  function onMapPointer(event) {
    hoverPoint = event.point;
    if (!hoverFrame) hoverFrame = requestAnimationFrame(pickAtPointer);
  }
  function onMapLeave() {
    hoverPoint = null;
    cancelAnimationFrame(hoverFrame);
    hoverFrame = 0;
    setMapCursor(null);
  }
  function pickAtPointer() {
    hoverFrame = 0;
    setMapCursor(hoverPoint ? timeNear(hoverPoint) : null);
  }
  function setMapCursor(t) {
    const canvas = mapInstance.value?.getCanvas();
    if (t === null) {
      cursor.hide('map');
      if (canvas) canvas.style.cursor = '';
    } else {
      cursor.show(t, 'map');
      if (canvas) canvas.style.cursor = 'crosshair';
    }
  }
  // The time of the route nearest to a point on screen, within HIT_PX: the closer end of
  // the nearest step between two fixes (not across a gap), or a fix.
  function timeNear(point) {
    const map = mapInstance.value;
    if (!map || !track.length) return null;
    const screen = track.map((fix) => map.project(fix.lngLat));
    let best = null;
    let bestD2 = HIT_PX * HIT_PX;
    const consider = (i, d2) => {
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = track[i].t;
      }
    };
    for (let i = 0; i < screen.length; i++) {
      const b = screen[i];
      consider(i, (b.x - point.x) ** 2 + (b.y - point.y) ** 2);
      if (i === 0 || track[i].gap) continue;
      const a = screen[i - 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length2 = dx * dx + dy * dy;
      if (!length2) continue;
      const f = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length2));
      consider(f < 0.5 ? i - 1 : i, (a.x + f * dx - point.x) ** 2 + (a.y + f * dy - point.y) ** 2);
    }
    return best;
  }

  const clock = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  // Start: a round "play" mark; end: a square "stop" mark, in the text colour of the theme
  // with an outline in the map's (styles below). The end goes first, so where the route
  // ends where it began, the start is on top.
  function addRouteMarkers(shown) {
    markers.forEach((marker) => marker.remove());
    markers = [];
    const { points } = shown;
    if (!points.length) return;

    const mark = (kind, label, at, point) => {
      const element = document.createElement('div');
      element.className = `gq-marker gq-marker-${kind}`;
      element.dataset.marker = kind;
      element.setAttribute('role', 'img');
      const text = at ? `${label}, ${clock.format(at)}` : label;
      element.setAttribute('aria-label', text);
      element.title = text;
      markers.push(new maplibregl.Marker({ element }).setLngLat(point).addTo(mapInstance.value));
    };
    if (points.length > 1) mark('end', 'End', shown.endAt, points[points.length - 1]);
    mark('start', 'Start', shown.startAt, points[0]);
  }

  // The whole route in view, clear of the buttons and the legend.
  function fitRoute(animate = true) {
    fitPoints(routePoints, animate);
  }
  function fitPoints(points, animate) {
    const map = mapInstance.value;
    if (!map || !points.length) return;
    const bounds = new maplibregl.LngLatBounds();
    points.forEach((point) => bounds.extend(point));
    map.fitBounds(bounds, {
      padding: { top: 56, right: 64, bottom: 56, left: 48 },
      maxZoom: 15,
      animate,
    });
  }
</script>

<template>
  <!-- Sized by the page (the parent gives the height); in full screen the whole window. -->
  <div
    ref="root"
    class="h-full w-full bg-surface"
    :class="coversWindow ? 'fixed inset-0 z-[70]' : 'relative'"
  >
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

    <MapControls
      v-show="drawn && !mapStore.loading && !mapStore.error"
      :map="mapInstance"
      :fullscreen="fullscreen"
      class="absolute right-2 top-2 z-[3]"
      @fit="fitRoute()"
      @toggle-fullscreen="toggleFullscreen"
    />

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
  /* What MapLibre draws itself (scale, attribution) in the theme's colours, and the route's
     start and end markers. */
  .gq-map {
    background: rgb(var(--color-map-land));
    font-family: var(--font-sans);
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
  /* The "i" is a dark SVG: invert it on the dark theme (white ends up near the surface). */
  .dark .gq-map .maplibregl-ctrl-attrib-button {
    background-color: rgb(255 255 255 / 0.85);
    filter: invert(0.85);
  }

  .gq-marker {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    background: rgb(var(--color-fg));
    border: 2px solid rgb(var(--color-map-land));
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.35);
  }
  .gq-marker-start {
    border-radius: 9999px;
  }
  .gq-marker-start::after {
    content: '';
    margin-left: 2px;
    border-left: 7px solid rgb(var(--color-map-land));
    border-top: 4.5px solid transparent;
    border-bottom: 4.5px solid transparent;
  }
  .gq-marker-end {
    border-radius: var(--radius);
  }
  /* The shared cursor: where the car was at the picked moment, with its time and speed. */
  .gq-cursor {
    width: 14px;
    height: 14px;
    border-radius: 9999px;
    background: rgb(var(--color-fg));
    border: 3px solid rgb(var(--color-map-land));
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.35);
    pointer-events: none;
  }
  .gq-cursor-label {
    position: absolute;
    left: calc(100% + 6px);
    top: 50%;
    transform: translateY(-50%);
    padding: 1px 6px;
    font: 500 11px/16px var(--font-mono);
    white-space: nowrap;
    color: rgb(var(--color-fg));
    background: rgb(var(--color-surface) / 0.92);
    border: 1px solid rgb(var(--color-line-strong));
    border-radius: var(--radius-sm);
  }
  .gq-cursor-flip .gq-cursor-label {
    left: auto;
    right: calc(100% + 6px);
  }
  .gq-marker-end::after {
    content: '';
    width: 8px;
    height: 8px;
    border-radius: 1px;
    background: rgb(var(--color-map-land));
  }
</style>
