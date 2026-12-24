<script setup>
  // The routes compared on one map (12.2, R17): each in its colour and its line (A solid, B
  // dashed, C dotted, D dash-dot; comparePaths.js), a ring where it began and its letter
  // where it ended; the letters of routes that end in one place side by side. A legend says
  // which line is which. Routes are drawn as their tracks come in.
  import { computed, nextTick, onUnmounted, ref, shallowRef, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { LoaderCircle, Map as MapIcon, MapPinOff } from '@lucide/vue';
  import { loadMaplibreAfterPaint } from '@/components/map/maplibre';
  import '@/assets/map.css';
  import { useTheme } from '@/composables/useTheme';
  import { useFullscreen } from '@/composables/useFullscreen';
  import { dateFormat, hourClock, locale } from '@/i18n/locale';
  import { applyPalette, buildMapStyle, readMapPalette } from '@/components/map/mapStyle';
  import MapControls from '@/components/map/MapControls.vue';
  import BaseEmptyState from '@/components/ui/BaseEmptyState.vue';
  import RouteSwatch from './RouteSwatch.vue';
  import {
    MAP_LETTERS,
    CURSOR_SOURCE,
    compareLayers,
    routeFeatures,
    sourceOf,
    spreadLabels,
  } from './comparePaths';

  const props = defineProps({
    // [{ letter, id, route (the list's row), state: loading | ready | error, shown
    // (speedRoute of its track, once ready) }], in letter order.
    routes: { type: Array, required: true },
    // The charts' cursor: [{ letter, lngLat }], where each route was then.
    cursor: { type: Array, default: () => [] },
  });
  // point: the route and moment pointed at on the map ({ letter, t }), or null.
  const emit = defineEmits(['retry', 'point']);
  const { t } = useI18n();
  const { isDark } = useTheme();

  const root = ref(null);
  const mapContainer = ref(null);
  // Shallow: Vue must not wrap the MapLibre map in a reactive proxy.
  const mapInstance = shallowRef(null);
  let mapLoaded = false;
  const noWebGL = ref(false);
  // MapLibre, in a chunk of its own (13.1): 'ready', 'failed', or null while it loads.
  // Asked for once the page has painted.
  let maplibregl = null;
  const lib = ref(null);
  loadMaplibreAfterPaint().then(
    (loaded) => {
      maplibregl = loaded;
      lib.value = 'ready';
    },
    () => {
      lib.value = 'failed';
    }
  );
  const { fullscreen, coversWindow, toggleFullscreen } = useFullscreen(root, () =>
    nextTick(() => mapInstance.value?.resize())
  );

  const withFix = computed(() => props.routes.filter((r) => r.shown?.points.length));
  const loading = computed(() => props.routes.filter((r) => r.state === 'loading'));
  const failed = computed(() => props.routes.filter((r) => r.state === 'error'));
  // unavailable: MapLibre didn't load; unsupported: no WebGL; loading: nothing to draw yet
  // (or MapLibre on its way); no-gps: all in, none with a position; failed: none loaded;
  // ready: something on the map.
  const status = computed(() => {
    if (lib.value === 'failed') return 'unavailable';
    if (noWebGL.value) return 'unsupported';
    if (withFix.value.length) return lib.value ? 'ready' : 'loading';
    if (loading.value.length) return 'loading';
    if (failed.value.length === props.routes.length) return 'failed';
    return 'no-gps';
  });
  const emptyState = computed(
    () =>
      ({
        unsupported: {
          icon: MapIcon,
          title: t('map.unsupported'),
          description: t('map.unsupportedText'),
        },
        unavailable: {
          icon: MapIcon,
          title: t('map.unsupported'),
          description: t('map.unavailableText'),
        },
        'no-gps': {
          icon: MapPinOff,
          title: t('compare.map.noGps'),
          description: t('compare.map.noGpsText'),
        },
        failed: { icon: MapIcon, title: t('map.notLoaded'), description: t('map.notLoadedText') },
      })[status.value] || null
  );
  const letters = (list) => list.map((r) => r.letter.toUpperCase()).join(', ');

  // "Thu, Jun 12 · 07:16": the legend's words for a route.
  const shortDay = dateFormat({ weekday: 'short', month: 'short', day: 'numeric' });
  const clock = dateFormat({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const legend = computed(() => {
    // Read again when the language or the clock changes.
    void locale.value;
    void hourClock.value;
    return props.routes.map((r) => ({
      letter: r.letter,
      label: r.route ? `${shortDay.format(r.route.start)} · ${clock.format(r.route.start)}` : '',
      noGps: r.state === 'ready' && !r.shown?.points.length,
    }));
  });

  watch(
    () => status.value === 'ready',
    (ready) => ready && (mapInstance.value ? draw() : initMap()),
    { immediate: true, flush: 'post' }
  );
  watch(() => props.routes, draw, { flush: 'post' });

  function initMap() {
    if (!mapContainer.value || mapInstance.value || noWebGL.value) return;
    const first = withFix.value[0]?.shown.points[0] || [0, 0];
    mapLoaded = false;
    try {
      mapInstance.value = new maplibregl.Map({
        container: mapContainer.value,
        style: buildMapStyle(readMapPalette()),
        center: first,
        zoom: 12,
        attributionControl: {},
        locale: { 'AttributionControl.ToggleAttribution': t('map.attribution') },
      });
    } catch {
      noWebGL.value = true;
      return;
    }
    const map = mapInstance.value;
    map.addControl(new maplibregl.ScaleControl(), 'bottom-right');
    map.on('move', spreadSoon);
    map.on('mousemove', onMapPointer);
    map.on('click', onMapPointer);
    map.on('mouseout', onMapLeave);
    map.on('load', () => {
      mapLoaded = true;
      const palette = readMapPalette();
      applyPalette(map, palette);
      const empty = { type: 'FeatureCollection', features: [] };
      for (const letter of MAP_LETTERS)
        map.addSource(sourceOf(letter), { type: 'geojson', data: empty });
      map.addSource(CURSOR_SOURCE, { type: 'geojson', data: empty });
      for (const layer of compareLayers(palette)) map.addLayer(layer);
      draw();
      showCursor();
    });
  }

  // What each letter's source holds now, so a route is set once.
  const drawnShown = {};
  let drawnIds = '';
  let fittedOnce = false;
  function draw() {
    const map = mapInstance.value;
    if (!map || !mapLoaded) return;
    for (const letter of MAP_LETTERS) {
      const shown = props.routes.find((r) => r.letter === letter)?.shown || null;
      if (drawnShown[letter] === shown) continue;
      drawnShown[letter] = shown;
      map
        .getSource(sourceOf(letter))
        .setData(shown ? routeFeatures(shown) : { type: 'FeatureCollection', features: [] });
    }
    placeEnds();
    // A route more or less: all of them in view again.
    const ids = withFix.value.map((r) => `${r.letter}:${r.id}`).join(' ');
    if (ids !== drawnIds) {
      drawnIds = ids;
      fitAll(fittedOnce);
      fittedOnce = true;
    }
  }

  // The charts' cursor: a dot on each route.
  function showCursor() {
    const map = mapInstance.value;
    if (!map || !mapLoaded) return;
    map.getSource(CURSOR_SOURCE)?.setData({
      type: 'FeatureCollection',
      features: props.cursor.map((dot) => ({
        type: 'Feature',
        properties: { letter: dot.letter },
        geometry: { type: 'Point', coordinates: dot.lngLat },
      })),
    });
  }
  watch(() => props.cursor, showCursor);

  // Pointing at a route (or tapping it): the moment of its nearest fix, within HIT_PX; the
  // first route of those as near.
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
    setPointed(null);
  }
  function pickAtPointer() {
    hoverFrame = 0;
    const map = mapInstance.value;
    if (!map || !hoverPoint) return setPointed(null);
    let best = null;
    let bestD2 = HIT_PX * HIT_PX;
    for (const route of withFix.value) {
      for (const fix of route.shown.track) {
        const p = map.project(fix.lngLat);
        const d2 = (p.x - hoverPoint.x) ** 2 + (p.y - hoverPoint.y) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = { letter: route.letter, t: fix.t };
        }
      }
    }
    setPointed(best);
  }
  function setPointed(point) {
    const canvas = mapInstance.value?.getCanvas();
    if (canvas) canvas.style.cursor = point ? 'crosshair' : '';
    emit('point', point);
  }

  // The letters where the routes ended: badges, as in the tiles (RouteBadge), named for
  // screen readers.
  let ends = [];
  function placeEnds() {
    const map = mapInstance.value;
    const wanted = withFix.value.map((r) => ({
      letter: r.letter,
      at: r.shown.points[r.shown.points.length - 1],
      time: r.shown.endAt,
    }));
    for (const end of ends.filter((e) => !wanted.some((w) => w.letter === e.letter))) {
      end.marker.remove();
    }
    ends = wanted.map((w) => {
      const old = ends.find((e) => e.letter === w.letter);
      const marker = old?.marker || newEnd(w.letter);
      marker.setLngLat(w.at);
      if (!old) marker.addTo(map);
      return { ...w, marker };
    });
    labelEnds();
    spread();
  }
  function newEnd(letter) {
    const element = document.createElement('div');
    element.className = 'gq-route-end';
    element.dataset.routeEnd = letter;
    element.setAttribute('role', 'img');
    element.style.background = `rgb(var(--color-route-${letter}))`;
    element.textContent = letter.toUpperCase();
    return new maplibregl.Marker({ element });
  }
  function labelEnds() {
    for (const end of ends) {
      const text = t('compare.map.end', {
        letter: end.letter.toUpperCase(),
        time: end.time ? clock.format(end.time) : '',
      });
      const element = end.marker.getElement();
      element.setAttribute('aria-label', text);
      element.title = text;
    }
  }
  watch([locale, hourClock], labelEnds);
  // Letters that meet go side by side.
  let spreadFrame = 0;
  function spreadSoon() {
    if (!spreadFrame) spreadFrame = requestAnimationFrame(spread);
  }
  function spread() {
    spreadFrame = 0;
    const map = mapInstance.value;
    if (!map) return;
    const shifts = spreadLabels(ends.map((end) => map.project(end.at)));
    ends.forEach((end, i) => end.marker.setOffset([shifts[i].dx, shifts[i].dy]));
  }

  // All the routes in view, clear of the buttons and the legend.
  function fitAll(animate = true) {
    const map = mapInstance.value;
    const points = withFix.value.flatMap((r) => r.shown.points);
    if (!map || !points.length) return;
    const bounds = new maplibregl.LngLatBounds();
    points.forEach((point) => bounds.extend(point));
    map.fitBounds(bounds, {
      padding: { top: 48, right: 60, bottom: 64, left: 40 },
      maxZoom: 15,
      animate,
    });
  }

  // The base map and the routes follow the theme; the tokens are read after <html> has
  // switched its class.
  watch(
    isDark,
    () => {
      const map = mapInstance.value;
      if (!map || !mapLoaded) return;
      const palette = readMapPalette();
      applyPalette(map, palette);
      for (const layer of compareLayers(palette)) {
        for (const [property, value] of Object.entries(layer.paint)) {
          map.setPaintProperty(layer.id, property, value);
        }
      }
    },
    { flush: 'post' }
  );
  watch(locale, () => {
    const button = root.value?.querySelector('.maplibregl-ctrl-attrib-button');
    if (button) {
      button.title = t('map.attribution');
      button.setAttribute('aria-label', t('map.attribution'));
    }
  });

  onUnmounted(() => {
    cancelAnimationFrame(spreadFrame);
    cancelAnimationFrame(hoverFrame);
    ends.forEach((end) => end.marker.remove());
    mapInstance.value?.remove();
    mapInstance.value = null;
  });
</script>

<template>
  <section
    ref="root"
    class="flex w-full flex-col overflow-hidden rounded-lg border border-line bg-surface"
    :class="coversWindow ? 'fixed inset-0 z-[70] rounded-none border-0' : 'relative'"
    :aria-label="t('compare.map.title')"
    data-compare-map
  >
    <div
      class="relative min-h-0"
      :class="fullscreen ? 'flex-1' : 'h-[320px] sm:h-[360px] xl:h-[420px]'"
      data-map-area
    >
      <div
        ref="mapContainer"
        class="gq-map absolute inset-0"
        :class="{ 'opacity-0': status !== 'ready' }"
      ></div>

      <BaseEmptyState
        v-if="emptyState"
        class="absolute inset-0 z-10"
        :icon="emptyState.icon"
        :title="emptyState.title"
        :description="emptyState.description"
        :data-map-state="status"
      />

      <div
        v-if="status === 'ready' || status === 'loading' || status === 'failed'"
        class="absolute left-1/2 top-3 z-[11] flex w-max max-w-[calc(100%-6.5rem)] -translate-x-1/2 flex-col items-center gap-2"
      >
        <p
          v-if="loading.length"
          class="gq-enter flex items-center gap-2 rounded border border-line-strong bg-surface/95 px-3 py-1.5 text-xs text-fg-secondary shadow-sm"
          role="status"
          data-map-state="loading"
        >
          <LoaderCircle class="h-3.5 w-3.5 animate-spin text-accent" aria-hidden="true" />
          {{ t('compare.map.loading', { routes: letters(loading) }, loading.length) }}
        </p>
        <p
          v-else-if="status === 'loading'"
          class="gq-enter flex items-center gap-2 rounded border border-line-strong bg-surface/95 px-3 py-1.5 text-xs text-fg-secondary shadow-sm"
          role="status"
          data-map-state="loading"
        >
          <LoaderCircle class="h-3.5 w-3.5 animate-spin text-accent" aria-hidden="true" />
          {{ t('map.loadingMap') }}
        </p>
        <p
          v-if="failed.length"
          class="gq-enter flex flex-wrap items-center gap-x-3 gap-y-1 rounded border border-danger/50 bg-surface/95 px-3 py-1.5 text-xs text-fg shadow-sm"
          data-map-state="failed"
        >
          <span role="alert">{{
            t('compare.map.failed', { routes: letters(failed) }, failed.length)
          }}</span>
          <button
            type="button"
            class="font-medium text-accent hover:underline"
            @click="failed.forEach((r) => emit('retry', r.id))"
          >
            {{ t('common.tryAgain') }}
          </button>
        </p>
      </div>

      <MapControls
        v-show="status === 'ready'"
        :map="mapInstance"
        :fullscreen="fullscreen"
        :fit-label="t('compare.map.fit')"
        :layers="false"
        class="absolute right-2 top-2 z-[3]"
        @fit="fitAll()"
        @toggle-fullscreen="toggleFullscreen"
      />

      <ul
        v-if="status === 'ready'"
        class="pointer-events-none absolute bottom-2 left-2 z-[3] flex max-w-[calc(100%-7rem)] flex-wrap gap-x-3.5 gap-y-1.5 rounded border border-line bg-surface/90 px-2.5 py-2 text-xs text-fg-secondary shadow-sm"
        :aria-label="t('compare.map.legend')"
        data-compare-legend
      >
        <li
          v-for="item in legend"
          :key="item.letter"
          class="flex items-center gap-1.5 whitespace-nowrap"
          :data-legend-route="item.letter"
        >
          <RouteSwatch :letter="item.letter" />
          <span class="font-mono font-semibold text-fg">{{ item.letter.toUpperCase() }}</span>
          <span class="max-sm:sr-only">· {{ item.label }}</span>
          <span v-if="item.noGps" class="text-muted">· {{ t('compare.map.noGpsShort') }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<style>
  /* Where a compared route ended: its letter on its colour, as in the tiles. */
  .gq-route-end {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 3px;
    border: 2px solid rgb(var(--color-map-land));
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.35);
    color: rgb(var(--color-route-fg));
    font: 700 12px/1 var(--font-mono);
    cursor: default;
  }
</style>
