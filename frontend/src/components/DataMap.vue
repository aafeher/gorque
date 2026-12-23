<script setup>
  import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { LoaderCircle, Map as MapIcon, MapPinOff } from '@lucide/vue';
  import { useMapStore } from '@/stores/mapStore';
  import { useTheme } from '@/composables/useTheme';
  import { dateFormat, hourClock, locale, numberFormat } from '@/i18n/locale';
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
  import { routeEvents } from '@/components/map/routeEvents';
  import { eventMarkers } from '@/components/map/eventMarkers';
  import { mapLayer } from '@/components/map/mapLayer';
  import { useCursorStore } from '@/stores/cursorStore';
  import { useRangeStore } from '@/stores/rangeStore';
  import { useReplayStore } from '@/stores/replayStore';
  import { rowsBetween } from '@/components/routes/routeRange';
  import SpeedLegend from '@/components/map/SpeedLegend.vue';
  import EventLegend from '@/components/map/EventLegend.vue';
  import MapLayerSwitch from '@/components/map/MapLayerSwitch.vue';
  import MapControls from '@/components/map/MapControls.vue';
  import ReplayBar from '@/components/map/ReplayBar.vue';
  import BaseEmptyState from '@/components/ui/BaseEmptyState.vue';
  import BaseProgress from '@/components/ui/BaseProgress.vue';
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
    // The map's height (classes): the page sizes it. In full screen it takes what the replay
    // bar leaves of the window.
    mapClass: { type: String, default: 'h-full' },
  });

  const { t } = useI18n();
  const mapStore = useMapStore();
  const { isDark } = useTheme();
  const cursor = useCursorStore();
  const rangeStore = useRangeStore();
  const replay = useReplayStore();

  const root = ref(null);
  const mapContainer = ref(null);
  const NO_FEATURES = { type: 'FeatureCollection', features: [] };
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
  // Which route the map shows ("device/session"), so it isn't drawn twice.
  let drawnKey = null;
  // The route's events (R8), shown while the Events layer is on; their kinds for the legend.
  let events = [];
  const eventKinds = ref([]);
  const marks = eventMarkers({
    getMap: () => mapInstance.value,
    keepOut,
    onPick: (event) => {
      replay.seek(event.t);
      spoken.value = t('map.event.moved', { time: clockSeconds.format(event.t) });
    },
  });
  // Said to screen readers: where a mark moved the replay.
  const spoken = ref('');

  // The route asked for: what the map shows of it (7.1). loading: the base map stays, with a
  // note on top, until the track is in; error: the page says why (RouteLoadError), the map
  // just waits; empty: no records at all; no-gps: records, but not one position. Ready with
  // the speeds still on their way (R14): the route in grey, and how far they are.
  const isAskedFor = () =>
    mapStore.currentDeviceId === props.selectedDeviceId &&
    mapStore.currentSessionId === props.selectedSessionId;
  const noFix = ref(false);
  // The browser can't draw maps at all (no WebGL).
  const noWebGL = ref(false);
  const status = computed(() => {
    if (!isAskedFor()) return 'loading';
    if (!mapStore.trackReady) return mapStore.error && !mapStore.loading ? 'error' : 'loading';
    if (!mapStore.fieldKeys.length) return 'empty';
    if (noWebGL.value) return 'unsupported';
    return noFix.value ? 'no-gps' : 'ready';
  });
  // What the route line shows: the layer picked, or grey until the speeds are in.
  const shownLayer = () => (mapStore.speedReady ? mapLayer.value : 'preview');
  const percent = numberFormat({ style: 'percent', maximumFractionDigits: 0 });
  const speedPercent = computed(() => percent.format(mapStore.speedProgress));
  const mapState = computed(
    () =>
      ({
        error: { title: t('map.notLoaded'), description: t('map.notLoadedText') },
        empty: { title: t('map.empty'), description: t('map.emptyText') },
        'no-gps': { title: t('map.noGps'), description: t('map.noGpsText') },
        unsupported: { title: t('map.unsupported'), description: t('map.unsupportedText') },
      })[status.value] || { title: '', description: '' }
  );

  // Another route: the one on the map goes at once, so it isn't taken for the new one.
  watch(
    () => [props.selectedDeviceId, props.selectedSessionId],
    ([deviceId, sessionId]) => {
      if (!deviceId || !sessionId) return;
      if (drawnKey !== `${deviceId}/${sessionId}`) {
        clearRoute();
        replay.reset();
      }
      mapStore.openRoute(deviceId, sessionId);
    },
    { immediate: true }
  );
  // Drawn once its track is in (also after "Try again"), in grey, and again in colour once
  // the speeds are in too. After the DOM update, so the container is there for the first
  // route.
  watch(
    () => [status.value === 'ready' || status.value === 'no-gps', mapStore.speedReady],
    ([ready]) => {
      if (!ready) return;
      if (mapInstance.value) updateMap();
      else initMap();
    },
    { immediate: true, flush: 'post' }
  );

  // The base map and the route follow the theme; the tokens are read after <html> has
  // switched its class.
  watch(
    isDark,
    () => {
      if (!mapInstance.value || !mapLoaded) return;
      applyPalette(mapInstance.value, readMapPalette(), shownLayer());
      showRange(false); // the palette brings the full opacity back
    },
    { flush: 'post' }
  );
  // Speed or Events (R8): the route's colours, and the marks of its events.
  watch(
    mapLayer,
    () => {
      if (!mapInstance.value || !mapLoaded) return;
      applyPalette(mapInstance.value, readMapPalette(), shownLayer());
      showRange(false);
      showEvents();
    },
    { flush: 'post' }
  );
  function showEvents() {
    if (mapLayer.value === 'events' && drawn.value && !drawn.value.preview) {
      marks.show(events);
      marks.dim(rangeStore.range);
    } else {
      marks.clear();
    }
  }
  // What lies over the map, for the event labels to keep clear of: its buttons, the layer
  // switch, the legend, MapLibre's scale and attribution, the start and end marks.
  function keepOut() {
    const map = mapInstance.value;
    if (!map || !root.value) return [];
    const box = map.getContainer().getBoundingClientRect();
    return [...root.value.querySelectorAll('[data-map-overlay], .maplibregl-ctrl, .gq-marker')]
      .filter((element) => element.offsetParent)
      .map((element) => {
        const r = element.getBoundingClientRect();
        return {
          left: r.left - box.left,
          top: r.top - box.top,
          right: r.right - box.left,
          bottom: r.bottom - box.top,
        };
      });
  }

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
    marks.clear();
    replay.reset();
    if (coversWindow.value) setCoversWindow(false);
    if (mapInstance.value) {
      mapInstance.value.remove();
      mapInstance.value = null;
    }
  });

  function initMap() {
    if (!mapContainer.value || mapInstance.value || noWebGL.value) return;

    const center = mapStore.dataMap.center?.length ? mapStore.dataMap.center : [0, 0];

    mapLoaded = false;
    try {
      mapInstance.value = new maplibregl.Map({
        container: mapContainer.value,
        style: buildMapStyle(readMapPalette()),
        center: [center[1], center[0]],
        zoom: 12,
        // Without "compact": one line on wide maps; on maps up to 640 px an "i" that starts
        // open and folds at the first drag.
        attributionControl: {},
        // MapLibre's own words: the attribution button (labelled again on a language switch).
        locale: { 'AttributionControl.ToggleAttribution': t('map.attribution') },
      });
    } catch {
      // No WebGL (switched off, or an old device): the map can't draw; the rest of the
      // page works as ever.
      noWebGL.value = true;
      return;
    }

    // Zoom, fit and full screen are MapControls; the speed legend takes the bottom left, so
    // the scale goes bottom right, over the attribution.
    mapInstance.value.addControl(new maplibregl.ScaleControl(), 'bottom-right');

    mapInstance.value.on('mousemove', onMapPointer);
    mapInstance.value.on('click', onMapPointer);
    mapInstance.value.on('mouseout', onMapLeave);
    // Dragging the map to look around lets go of the car the replay follows.
    mapInstance.value.on('dragstart', () => {
      if (replay.time !== null) replay.setFollow(false);
    });

    mapInstance.value.on('load', () => {
      mapLoaded = true;
      // The theme may have changed while the map was loading.
      applyPalette(mapInstance.value, readMapPalette(), shownLayer());
      updateMap();
    });
  }

  function updateMap() {
    const map = mapInstance.value;
    if (!map || !mapLoaded || !isAskedFor() || !mapStore.trackReady) return;
    const route = `${props.selectedDeviceId}/${props.selectedSessionId}`;
    const preview = !mapStore.speedReady;
    const key = `${route}/${preview ? 'preview' : 'full'}`;
    if (drawnKey === key) return;
    // The same route in colour now: it stays where it is.
    const again = drawnKey === `${route}/preview`;
    drawnKey = key;

    const shown = speedRoute(mapStore.dataMap.data);
    noFix.value = !shown.points.length;
    if (noFix.value) {
      drawn.value = null;
      return;
    }

    if (map.getSource(ROUTE_SOURCE)) {
      map.getSource(ROUTE_SOURCE).setData(shown.route);
      applyPalette(map, readMapPalette(), shownLayer());
    } else {
      map.addSource(ROUTE_SOURCE, { type: 'geojson', data: shown.route });
      for (const layer of routeLayers(readMapPalette(), {}, shownLayer())) map.addLayer(layer);
      map.addSource(RANGE_SOURCE, { type: 'geojson', data: NO_FEATURES });
      for (const layer of routeLayers(readMapPalette(), RANGE, shownLayer())) {
        map.addLayer(layer);
      }
    }
    drawn.value = {
      preview,
      // A single fix is a point without a line: nothing for the legend to explain.
      source: shown.route.features.length ? shown.source : null,
      hasUnknown: shown.hasUnknown,
      hasGap: shown.hasGap,
    };

    routePoints = shown.points;
    track = shown.track;
    events = preview ? [] : routeEvents(mapStore.dataMap.data, track);
    eventKinds.value = [...new Set(events.map((event) => event.kind))];
    addRouteMarkers(shown);
    updateCursor();
    showRange(false);
    // The first route jumps into view; from one route to the next the map flies (7.2), unless
    // the system asks for reduced motion (MapLibre then jumps by itself).
    if (!again) fitPoints(routePoints, shownOnce, SWITCH_MS);
    shownOnce = true;
    // After the legend is on the page, so the labels keep clear of it.
    nextTick(showEvents);
  }

  // Nothing of the route left behind: line, markers, cursor, picked stretch.
  function clearRoute() {
    if (drawnKey === null) return; // nothing drawn yet
    drawnKey = null;
    noFix.value = false;
    drawn.value = null;
    routePoints = [];
    track = [];
    events = [];
    eventKinds.value = [];
    marks.clear();
    markers.forEach((marker) => marker.remove());
    markers = [];
    updateCursor();
    const map = mapInstance.value;
    if (!map || !mapLoaded) return;
    map.getSource(ROUTE_SOURCE)?.setData(NO_FEATURES);
    map.getSource(RANGE_SOURCE)?.setData(NO_FEATURES);
  }

  // The stretch picked on a chart (6.3): drawn on top in full, the rest of the route dimmed,
  // and the map moved to it (not while it is dragged along on a chart). Without one, the
  // whole route again.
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
    marks.dim(range);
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
  const clockSeconds = dateFormat({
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

  // The times of the route's readings, for the replay bar (R10); none while it loads.
  const readingTimes = computed(() =>
    isAskedFor()
      ? Object.keys(mapStore.dataMap.data || {})
          .map((time) => new Date(time).getTime())
          .filter(Number.isFinite)
          .sort((a, b) => a - b)
      : []
  );
  // Follow car: the map keeps the replay's car in the middle, at the zoom it has. Moved to it
  // in a short glide when following starts, then along with it.
  let following = false;
  watch(
    () => [replay.time, replay.follow],
    ([time, follow]) => {
      const map = mapInstance.value;
      const at = follow && time !== null && map && mapLoaded ? trackAt(track, time) : null;
      if (!at) {
        following = false;
        return;
      }
      if (!following) {
        following = true;
        map.easeTo({ center: at.lngLat, duration: 400 });
      } else if (!map.isEasing()) {
        map.jumpTo({ center: at.lngLat });
      }
    }
  );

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

  const clock = dateFormat({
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

    const mark = (kind, at, point) => {
      const element = document.createElement('div');
      element.className = `gq-marker gq-marker-${kind}`;
      element.dataset.marker = kind;
      element.setAttribute('role', 'img');
      markerTimes.set(element, at);
      labelMarker(element);
      markers.push(new maplibregl.Marker({ element }).setLngLat(point).addTo(mapInstance.value));
    };
    if (points.length > 1) mark('end', shown.endAt, points[points.length - 1]);
    mark('start', shown.startAt, points[0]);
  }
  // "Start, 12:44": the marker's name and tooltip, in the language on show.
  const markerTimes = new WeakMap();
  function labelMarker(element) {
    const at = markerTimes.get(element);
    const label = t(`map.${element.dataset.marker}`);
    const text = at ? `${label}, ${clock.format(at)}` : label;
    element.setAttribute('aria-label', text);
    element.title = text;
  }
  // Drawn by hand, so labelled again by hand when the language or the clock changes.
  watch([locale, hourClock], () => {
    markers.forEach((marker) => labelMarker(marker.getElement()));
    marks.relabel();
    const button = root.value?.querySelector('.maplibregl-ctrl-attrib-button');
    if (button) {
      button.title = t('map.attribution');
      button.setAttribute('aria-label', t('map.attribution'));
    }
  });

  // The whole route in view, clear of the buttons and the legend.
  function fitRoute(animate = true) {
    fitPoints(routePoints, animate);
  }
  function fitPoints(points, animate, duration) {
    const map = mapInstance.value;
    if (!map || !points.length) return;
    const bounds = new maplibregl.LngLatBounds();
    points.forEach((point) => bounds.extend(point));
    map.fitBounds(bounds, {
      padding: { top: 56, right: 64, bottom: 56, left: 48 },
      maxZoom: 15,
      animate,
      ...(duration && { duration }),
    });
  }
  // How long the flight from one route to the next takes, and whether one was shown yet.
  const SWITCH_MS = 800;
  let shownOnce = false;
</script>

<template>
  <!-- Sized by the page (the parent gives the height); in full screen the whole window. -->
  <div
    ref="root"
    class="flex w-full flex-col bg-surface"
    :class="coversWindow ? 'fixed inset-0 z-[70]' : 'relative'"
  >
    <div class="relative min-h-0" :class="fullscreen ? 'flex-1' : mapClass" data-map-area>
      <div
        ref="mapContainer"
        class="gq-map absolute inset-0"
        :class="{ 'opacity-0': status !== 'loading' && status !== 'ready' }"
      ></div>

      <p
        v-if="status === 'loading'"
        class="gq-enter absolute left-1/2 top-3 z-[4] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded border border-line-strong bg-surface/95 px-3 py-1.5 text-xs text-fg-secondary shadow-sm"
        role="status"
        data-map-state="loading"
      >
        <LoaderCircle class="h-3.5 w-3.5 animate-spin text-accent" aria-hidden="true" />
        {{ t('map.loading') }}
      </p>

      <div
        v-else-if="status === 'ready' && drawn?.preview"
        class="gq-enter absolute left-1/2 top-3 z-[4] flex w-[min(260px,calc(100%-6.5rem))] -translate-x-1/2 flex-col gap-2 rounded border border-line-strong bg-surface/95 px-3.5 py-2.5 text-[13px] text-fg shadow-sm"
        data-map-state="speed"
        :data-map-failed="mapStore.error ? '' : undefined"
      >
        <p class="flex items-baseline justify-between gap-3">
          <span role="status">{{
            mapStore.error ? t('map.speedFailed') : t('map.loadingSpeed')
          }}</span>
          <span v-if="!mapStore.error" class="font-mono text-fg-secondary" aria-hidden="true">
            {{ speedPercent }}
          </span>
        </p>
        <BaseProgress
          v-if="!mapStore.error"
          :value="mapStore.speedProgress"
          :label="t('map.loadingSpeed')"
          size="md"
        />
      </div>

      <BaseEmptyState
        v-else-if="status !== 'ready'"
        class="absolute inset-0 z-10"
        :icon="status === 'no-gps' ? MapPinOff : MapIcon"
        :title="mapState.title"
        :description="mapState.description"
        :data-map-state="status"
      />

      <MapControls
        v-show="drawn && status === 'ready'"
        :map="mapInstance"
        :fullscreen="fullscreen"
        class="absolute right-2 top-2 z-[3]"
        data-map-overlay
        @fit="fitRoute()"
        @toggle-fullscreen="toggleFullscreen"
      />

      <MapLayerSwitch
        v-if="drawn && status === 'ready'"
        class="absolute left-2 top-2 z-[3] hidden md:inline-flex"
        data-map-overlay
      />

      <SpeedLegend
        v-if="drawn?.source && !drawn.preview && status === 'ready' && mapLayer === 'speed'"
        :source="drawn.source"
        :has-unknown="drawn.hasUnknown"
        :has-gap="drawn.hasGap"
        class="absolute left-2 top-2 z-[3] md:bottom-2 md:top-auto"
        data-map-overlay
      />
      <EventLegend
        v-if="drawn && !drawn.preview && status === 'ready' && mapLayer === 'events'"
        :kinds="eventKinds"
        class="absolute left-2 top-2 z-[3] md:bottom-2 md:top-auto"
        data-map-overlay
      />
    </div>

    <p class="sr-only" aria-live="polite" data-map-spoken>{{ spoken }}</p>

    <ReplayBar
      v-if="status !== 'empty'"
      :times="readingTimes"
      :disabled="status === 'loading' || status === 'error' || !mapStore.speedReady"
      :waiting="status === 'ready' && !mapStore.speedReady"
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

  /* The Events layer (R8): top speed and top revs as dots, stops as squares (the end mark's
     shape, drawn small), each a 24 px button with its label beside it where there is room
     (data-label, from placeLabels); without room, the label shows on hover and focus. The
     legend's swatches look the same. */
  .gq-event {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
  }
  .gq-event:hover,
  .gq-event:focus-visible {
    z-index: 2;
  }
  .gq-event:focus-visible {
    outline: none;
  }
  .gq-event::before {
    content: '';
    box-sizing: border-box;
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.35);
  }
  .gq-event:focus-visible::before {
    outline: 2px solid rgb(var(--color-accent));
    outline-offset: 2px;
  }
  .gq-event-maxSpeed::before,
  .gq-event-maxRpm::before {
    width: 16px;
    height: 16px;
    border-radius: 9999px;
    border: 2.5px solid rgb(var(--color-map-land));
  }
  .gq-event-stop::before {
    width: 13px;
    height: 13px;
    border-radius: 2px;
    background: rgb(var(--color-map-land));
    border: 2.5px solid rgb(var(--color-fg));
  }
  .gq-event-maxSpeed::before,
  .gq-event-swatch.gq-event-maxSpeed {
    background: rgb(var(--color-speed-5));
  }
  .gq-event-maxRpm::before,
  .gq-event-swatch.gq-event-maxRpm {
    background: rgb(var(--color-series-2));
  }
  .gq-event-swatch {
    display: block;
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 9999px;
  }
  .gq-event-swatch.gq-event-stop {
    width: 9px;
    height: 9px;
    border-radius: 1px;
    background: rgb(var(--color-map-land));
    border: 2px solid rgb(var(--color-fg));
  }
  .gq-event-out {
    opacity: 0.35;
  }
  .gq-event-label {
    position: absolute;
    padding: 2px 7px;
    font: 500 12px/18px var(--font-mono);
    white-space: nowrap;
    color: rgb(var(--color-fg));
    background: rgb(var(--color-raised));
    border: 1px solid rgb(var(--color-line-strong));
    border-radius: var(--radius-sm);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.25);
  }
  .gq-event[data-label='right'] .gq-event-label,
  .gq-event[data-label='none']:is(:hover, :focus-visible) .gq-event-label {
    left: calc(100% + 2px);
    top: 50%;
    transform: translateY(-50%);
  }
  .gq-event[data-label='left'] .gq-event-label {
    right: calc(100% + 2px);
    top: 50%;
    transform: translateY(-50%);
  }
  .gq-event[data-label='top'] .gq-event-label {
    bottom: calc(100% + 2px);
    left: 50%;
    transform: translateX(-50%);
  }
  .gq-event[data-label='bottom'] .gq-event-label {
    top: calc(100% + 2px);
    left: 50%;
    transform: translateX(-50%);
  }
  .gq-event[data-label='none']:not(:hover, :focus-visible) .gq-event-label {
    display: none;
  }
</style>
