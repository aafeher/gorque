<script setup>
  // The routes' readings over each other (12.3, R17): a chart for each metric, the routes
  // lined up by the distance driven or by the time from their start, one cursor for all of
  // them and the map. The metrics shown are kept on the device; "Add metric" offers those
  // with readings on any of the routes.
  import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { LineChart } from '@lucide/vue';
  import { numberFormat, locale } from '@/i18n/locale';
  import { useChartStore } from '@/stores/chartStore';
  import { useCompareStore } from '@/stores/compareStore';
  import { TRACK_KEYS, withReadings } from '@/stores/routeLoad';
  import { KEYS } from '@/components/routes/routeStats';
  import MetricPicker from '@/components/charts/MetricPicker.vue';
  import BaseEmptyState from '@/components/ui/BaseEmptyState.vue';
  import BaseSkeleton from '@/components/ui/BaseSkeleton.vue';
  import ComparePanel from './ComparePanel.vue';
  import RouteSwatch from './RouteSwatch.vue';
  import {
    ALIGNS,
    alignedPoints,
    canonicalKey,
    keyFor,
    readingAt,
    timeAtX,
    xTicks,
  } from './compareSeries';

  const props = defineProps({
    // [{ letter, id, state, prepared (prepareRoute, once its track is in), entry (the
    // compare store's) }], in letter order.
    routes: { type: Array, required: true },
  });
  const { t } = useI18n();
  const compare = useCompareStore();
  const charts = useChartStore();
  onMounted(() => charts.fetchChartConfigurations());

  // The metrics on the charts: chosen here (kept on the device), else the car's speed and
  // the revs.
  const METRICS_KEY = 'gorque.compare.metrics';
  const MAX_METRICS = 6;
  function stored() {
    try {
      const list = JSON.parse(globalThis.localStorage?.getItem(METRICS_KEY) || 'null');
      return Array.isArray(list) ? list.filter((key) => typeof key === 'string') : null;
    } catch {
      return null;
    }
  }
  const chosen = ref(stored());
  const counts = computed(() => props.routes.map((r) => r.entry?.counts).filter(Boolean));
  const has = (keys) => counts.value.some((c) => keys.some((key) => c[key] > 0));
  const metrics = computed(() => {
    if (chosen.value) return chosen.value;
    if (!counts.value.length) return [];
    return [has(KEYS.obdSpeed) ? 'kd' : 'kff1001', 'kc'];
  });
  watch(metrics, (keys) => compare.want(keys), { immediate: true });
  function setMetrics(keys) {
    chosen.value = keys;
    try {
      globalThis.localStorage?.setItem(METRICS_KEY, JSON.stringify(keys));
    } catch {
      // storage blocked: the choice lasts until the page closes
    }
  }

  const metricOf = (key) => charts.metricOf(key);
  // "Add metric": what has readings on any route, by name, one entry for kd and k0d.
  const options = computed(() => {
    void locale.value;
    const shown = new Set(metrics.value.map(canonicalKey));
    const keys = new Set();
    for (const c of counts.value) {
      for (const key of withReadings(Object.keys(c), c)) {
        if (!TRACK_KEYS.includes(key)) keys.add(canonicalKey(key));
      }
    }
    const collator = new Intl.Collator(locale.value);
    return [...keys]
      .filter((key) => !shown.has(key) && charts.catalogue.has(key))
      .map((key) => ({ ...metricOf(key), n: null, refused: null }))
      .sort((a, b) => collator.compare(a.name, b.name));
  });
  function add(key) {
    if (metrics.value.length < MAX_METRICS) setMetrics([...metrics.value, key]);
  }
  function remove(key) {
    setMetrics(metrics.value.filter((k) => k !== key));
  }

  // The routes the charts can line up: by distance only those with GPS positions.
  const align = computed(() => compare.align);
  const ready = computed(() => props.routes.filter((r) => r.prepared));
  const lined = computed(() =>
    ready.value.filter((r) => align.value !== 'distance' || r.prepared.along.length)
  );
  const noGps = computed(() =>
    align.value === 'distance' ? ready.value.filter((r) => !r.prepared.along.length) : []
  );
  const max = computed(() => {
    const ends = lined.value.map((r) =>
      align.value === 'distance' ? r.prepared.km : (r.prepared.end - r.prepared.start) / 60000
    );
    return Math.max(...ends.filter(Number.isFinite), 0) || 1;
  });

  // Each route's points of a metric, worked out again only when its readings or the
  // alignment change.
  const cache = new Map();
  function pointsOf(route, key) {
    const id = `${route.id}|${key}|${align.value}`;
    const hit = cache.get(id);
    if (hit?.data === route.entry.data && hit.prepared === route.prepared) return hit.points;
    const points = alignedPoints(route.entry.data, key, route.prepared, align.value);
    cache.set(id, { data: route.entry.data, prepared: route.prepared, points });
    return points;
  }
  const panels = computed(() =>
    metrics.value.map((metric) => ({
      metric: metricOf(metric),
      lines: lined.value.map((route) => {
        const key = keyFor(route.entry.counts, metric);
        const loaded = route.entry.loaded.has(key) || !(route.entry.counts?.[key] > 0);
        return {
          letter: route.letter,
          route,
          points: loaded ? pointsOf(route, key) : [],
          loading: !loaded && route.entry.metrics !== 'error',
        };
      }),
    }))
  );
  const failed = computed(() => ready.value.filter((r) => r.entry.metrics === 'error'));

  // The cursor: each route's reading at its moment there.
  const cursorX = computed(() => compare.cursor?.x ?? null);
  const moments = computed(() => {
    const x = cursorX.value;
    if (x === null) return null;
    return Object.fromEntries(
      lined.value.map((r) => [r.letter, timeAtX(r.prepared, x, align.value)])
    );
  });
  const readingsOf = (panel) =>
    moments.value &&
    panel.lines.map((line) => ({
      letter: line.letter,
      reading: readingAt(line.points, moments.value[line.letter]),
    }));
  function onCursor(x, source) {
    if (x === null) compare.hideCursor(source);
    else compare.showCursor(x, source);
  }
  onBeforeUnmount(() => compare.hideCursor());

  const km = (digits) => numberFormat({ minimumFractionDigits: 0, maximumFractionDigits: digits });
  const kmTick = km(1);
  const kmExact = numberFormat({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const minExact = numberFormat({ minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const xLabel = (x, exact = false) => {
    void locale.value;
    return align.value === 'distance'
      ? `${(exact ? kmExact : kmTick).format(x)} km`
      : `${(exact ? minExact : kmTick).format(x)} ${t('unit.min')}`;
  };
  const xText = computed(() => (cursorX.value === null ? '' : xLabel(cursorX.value, true)));
  const step = computed(() => max.value / 100);
  const panelLabel = (panel) =>
    t(`compare.charts.label.${align.value}`, {
      name: panel.metric.name,
      routes: panel.lines.map((line) => line.letter.toUpperCase()).join(', '),
    });

  // The x axis under the charts, lined up with their plots (ComparePanel's GUTTER, RIGHT).
  const GUTTER = 40;
  const RIGHT = 8;
  const axis = ref(null);
  const axisWidth = ref(0);
  let observer = null;
  onMounted(() => {
    observer = new ResizeObserver(() => (axisWidth.value = axis.value?.clientWidth || 0));
    if (axis.value) observer.observe(axis.value);
  });
  watch(axis, (element) => element && observer?.observe(element));
  onBeforeUnmount(() => observer?.disconnect());
  const plotWidth = computed(() => Math.max(0, axisWidth.value - GUTTER - RIGHT));
  const xOf = (x) => GUTTER + (x / max.value) * plotWidth.value;
  const ticks = computed(() =>
    xTicks(max.value, Math.max(2, Math.floor(plotWidth.value / 90))).map((x) => ({
      x,
      left: xOf(x),
      text: xLabel(x),
    }))
  );
  // The cursor's place on the axis covers the numbers near it.
  const shownTicks = computed(() =>
    cursorLeft.value === null
      ? ticks.value
      : ticks.value.filter((tick) => Math.abs(tick.left - cursorLeft.value) > 48)
  );
  const cursorLeft = computed(() => {
    if (cursorX.value === null) return null;
    return Math.min(Math.max(xOf(cursorX.value), 34), axisWidth.value - 34);
  });
</script>

<template>
  <section
    class="space-y-3 rounded-lg border border-line bg-surface p-3 sm:p-4"
    aria-labelledby="compare-charts-title"
    data-compare-charts
  >
    <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <h2 id="compare-charts-title" class="text-[15px] font-semibold text-fg">
        {{ t('compare.charts.title') }}
      </h2>
      <span id="compare-align-label" class="text-xs text-muted">{{
        t('compare.charts.alignedBy')
      }}</span>
      <div
        role="group"
        aria-labelledby="compare-align-label"
        class="flex gap-0.5 rounded border border-line-strong bg-field p-[3px]"
      >
        <button
          v-for="option in ALIGNS"
          :key="option"
          type="button"
          class="h-[30px] rounded-[3px] px-3 text-[13px] transition-colors"
          :class="
            align === option
              ? 'bg-raised font-semibold text-fg'
              : 'font-medium text-fg-secondary hover:text-fg'
          "
          :aria-pressed="align === option"
          :data-align="option"
          @click="compare.setAlign(option)"
        >
          {{ t(`compare.charts.by.${option}`) }}
        </button>
      </div>
      <ul
        v-if="lined.length"
        class="flex flex-wrap items-center gap-x-3 gap-y-1"
        :aria-label="t('compare.map.legend')"
        data-charts-legend
      >
        <li
          v-for="route in lined"
          :key="route.letter"
          class="flex items-center gap-1.5 font-mono text-xs font-semibold text-fg"
        >
          <RouteSwatch :letter="route.letter" />{{ route.letter.toUpperCase() }}
        </li>
      </ul>
      <MetricPicker
        v-if="metrics.length < MAX_METRICS"
        class="ml-auto"
        panel-id="compare"
        :n="0"
        :options="options"
        :text="t('compare.charts.add')"
        :button-label="t('compare.charts.add')"
        :empty-text="t('compare.charts.noMore')"
        plain
        @pick="add"
      />
    </div>

    <p v-if="noGps.length" class="text-xs text-muted" data-charts-no-gps>
      {{
        t(
          'compare.charts.noGps',
          { routes: noGps.map((r) => r.letter.toUpperCase()).join(', ') },
          noGps.length
        )
      }}
    </p>
    <p
      v-if="failed.length"
      class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg"
      data-charts-failed
    >
      <span role="alert">{{
        t(
          'compare.charts.failed',
          { routes: failed.map((r) => r.letter.toUpperCase()).join(', ') },
          failed.length
        )
      }}</span>
      <button
        type="button"
        class="font-medium text-accent hover:underline"
        @click="failed.forEach((r) => compare.retry(r.id))"
      >
        {{ t('common.tryAgain') }}
      </button>
    </p>

    <div v-if="!ready.length" class="space-y-2" aria-busy="true">
      <BaseSkeleton class="h-[150px]" />
      <BaseSkeleton class="h-[150px]" />
    </div>
    <BaseEmptyState
      v-else-if="!metrics.length"
      :icon="LineChart"
      class="rounded border border-dashed border-line py-10"
      :title="t('compare.charts.empty')"
      :description="t('compare.charts.emptyText')"
      data-charts-empty
    />
    <BaseEmptyState
      v-else-if="!lined.length"
      :icon="LineChart"
      class="rounded border border-dashed border-line py-10"
      :title="t('compare.charts.noGpsAll')"
      :description="t('compare.charts.noGpsAllText')"
      data-charts-empty
    />
    <template v-else>
      <div class="space-y-2">
        <ComparePanel
          v-for="panel in panels"
          :key="panel.metric.key"
          :metric="panel.metric"
          :lines="panel.lines"
          :max="max"
          :readings="readingsOf(panel)"
          :cursor-x="cursorX"
          :x-text="xText"
          :step="step"
          :label="panelLabel(panel)"
          @cursor="onCursor"
          @remove="remove(panel.metric.key)"
        />
      </div>
      <div
        ref="axis"
        class="relative mx-2 h-5 border-x border-transparent font-mono text-[11px] text-subtle"
        aria-hidden="true"
        data-charts-axis
      >
        <span
          v-for="tick in shownTicks"
          :key="tick.x"
          class="absolute top-0.5 whitespace-nowrap"
          :style="{
            left: `${tick.left}px`,
            transform: tick.x === 0 ? 'none' : 'translateX(-50%)',
          }"
          >{{ tick.text }}</span
        >
        <span
          v-if="cursorLeft !== null"
          class="absolute top-0 z-[1] -translate-x-1/2 whitespace-nowrap rounded-[3px] bg-fg px-1.5 py-px font-semibold text-surface"
          :style="{ left: `${cursorLeft}px` }"
          data-axis-cursor
          >{{ xText }}</span
        >
      </div>
    </template>
  </section>
</template>
