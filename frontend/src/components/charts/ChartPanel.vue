<script setup>
  // One chart's plot (R9b's panel draws the metrics' chips above it): the readings over time,
  // the shared cursor with each metric's reading, the picked stretch as its zoom.
  import {
    computed,
    defineAsyncComponent,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    shallowRef,
    watch,
  } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { useCursorStore } from '@/stores/cursorStore';
  import { useRangeStore } from '@/stores/rangeStore';
  import {
    chartOptions,
    formatClock,
    formatValue,
    readingsByTime,
    seriesColor,
    seriesNames,
  } from './chartTheme';
  import { nearestTime } from './chartSeries';

  // ApexCharts (some 575 kB of the build) comes in a chunk of its own (13.1): the panel, its
  // chips and its menu are there at once, the plot once it is in. Asked for again twice if
  // it doesn't load.
  const VueApexCharts = defineAsyncComponent({
    loader: () => import('vue3-apexcharts'),
    onError: (error, retry, fail, attempts) => (attempts <= 2 ? retry() : fail()),
  });

  // A plot is drawn once its panel comes near the screen (13.2b): drawing one holds the page
  // up for a while, and on a phone all three are below the fold as the page opens. The chunk
  // comes when the browser is idle meanwhile, so a scroll down doesn't wait for it.
  const NEAR = '200px 0px';
  let chunkAsked = false;
  function askForChunkWhenIdle() {
    if (chunkAsked) return;
    chunkAsked = true;
    const idle = window.requestIdleCallback || ((callback) => setTimeout(callback, 1000));
    idle(() => import('vue3-apexcharts').catch(() => {}), { timeout: 4000 });
  }

  const props = defineProps({
    // { id, series: [{ key, name, unit, data }] }: a panel of the chart store's panelSeries
    chart: { type: Object, required: true },
    // What the chart shows, for its accessible name: its metrics' names.
    label: { type: String, required: true },
    // readChartPalette() of the current theme, plus { dark }
    palette: { type: Object, required: true },
    // The time of every reading of the route (epoch ms, oldest first): where the cursor stops.
    times: { type: Array, default: () => [] },
  });

  const { t } = useI18n();
  const plot = ref(null);

  // The options follow the theme, the metrics and their units. ApexCharts goes back to the
  // whole route when they change; the picked stretch comes back after the redraw (syncZoom).
  const options = computed(() =>
    chartOptions({ chart: props.chart, palette: props.palette, isDark: props.palette.dark })
  );
  const series = computed(() => {
    const names = seriesNames(props.chart.series);
    return props.chart.series.map((s, i) => ({ name: names[i], data: s.data }));
  });
  const readings = computed(() => readingsByTime(props.chart.series));

  // The shared cursor (6.2): one moment of the route, shown on every chart and on the map.
  const cursor = useCursorStore();
  const pointerSource = computed(() => `chart-${props.chart.id}`);
  const keysSource = computed(() => `keys-${props.chart.id}`);

  // Where ApexCharts drew the plot, read again after each draw (data, zoom, pan, resize).
  const area = ref(null);
  const scale = shallowRef(null);
  function readScale() {
    const g = plot.value?.chart?.w?.globals;
    if (!g || !g.gridWidth || !area.value) {
      scale.value = null;
      return;
    }
    // The range of each metric: that of its axis (with two units, the left or the right one).
    scale.value = {
      minX: g.minX,
      maxX: g.maxX,
      minYs: g.minYArr || [g.minY],
      maxYs: g.maxYArr || [g.maxY],
      left: g.translateX,
      top: g.translateY,
      width: g.gridWidth,
      height: g.gridHeight,
      boxWidth: area.value.clientWidth,
    };
  }
  const readScaleSoon = () => nextTick(readScale);

  // The picked stretch (6.3) is every chart's zoom: zooming or dragging one chart picks it,
  // the others and the map follow. Zoomed out to the whole route (or past it): none.
  const rangeStore = useRangeStore();
  function pick(min, max, how) {
    const first = props.times[0];
    const last = props.times[props.times.length - 1];
    if (!Number.isFinite(min) || !Number.isFinite(max) || (min <= first && max >= last)) {
      rangeStore.clear();
      return;
    }
    rangeStore.select(Math.max(min, first), Math.min(max, last), how, props.chart.id);
  }
  function syncZoom() {
    const chart = plot.value?.chart;
    const g = chart?.w?.globals;
    if (!g) return;
    const range = rangeStore.range;
    // The chart being dragged along is there already, a frame ahead.
    if (range?.how === 'pan' && range.by === props.chart.id) return;
    if (range) {
      if (Math.abs(g.minX - range.from) > 1 || Math.abs(g.maxX - range.to) > 1) {
        chart.zoomX(range.from, range.to);
      }
    } else if (g.zoomed) {
      chart.resetSeries();
    }
  }
  watch(() => rangeStore.range, syncZoom);
  // Also on the first draw: a chart that joins (a metric split off) shows the picked stretch.
  function onUpdated() {
    readScaleSoon();
    syncZoom();
  }
  function onZoomed(context, { xaxis } = {}) {
    readScaleSoon();
    pick(xaxis?.min, xaxis?.max, 'zoom');
  }
  // Dragging the stretch along: once a frame.
  let panFrame = 0;
  let panTo = null;
  function onScrolled(context, { xaxis } = {}) {
    readScaleSoon();
    panTo = xaxis;
    if (!panFrame) {
      panFrame = requestAnimationFrame(() => {
        panFrame = 0;
        pick(panTo?.min, panTo?.max, 'pan');
      });
    }
  }
  const onResetZoom = () => rangeStore.clear();
  let resizeObserver = null;
  const near = ref(typeof IntersectionObserver === 'undefined');
  let nearObserver = null;
  onMounted(() => {
    resizeObserver = new ResizeObserver(() => requestAnimationFrame(readScale));
    resizeObserver.observe(area.value);
    if (near.value) return;
    askForChunkWhenIdle();
    nearObserver = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.value = true;
        nearObserver.disconnect();
        nearObserver = null;
      },
      { rootMargin: NEAR }
    );
    nearObserver.observe(area.value);
  });
  onBeforeUnmount(() => {
    resizeObserver?.disconnect();
    nearObserver?.disconnect();
    cancelAnimationFrame(frame);
    cancelAnimationFrame(panFrame);
    cursor.hide(pointerSource.value);
    cursor.hide(keysSource.value);
  });

  const xOf = (t, s) =>
    s.maxX > s.minX ? s.left + ((t - s.minX) / (s.maxX - s.minX)) * s.width : s.left + s.width / 2;
  // ApexCharts keeps the range of each series (that of its axis), not of each axis.
  function yOf(v, s, i) {
    const min = s.minYs[i] ?? s.minYs[0];
    const max = s.maxYs[i] ?? s.maxYs[0];
    return max > min ? s.top + s.height - ((v - min) / (max - min)) * s.height : null;
  }

  // The cursor on this chart: a line at its time, a dot on each shown metric with a reading
  // then, and the readings. Nothing when the moment is outside what the chart shows. A
  // replay's moment falls between readings: the line goes on smoothly, the readings are the
  // nearest ones.
  const at = computed(() => {
    const t = cursor.time;
    const s = scale.value;
    if (t === null || !s || t < s.minX || t > s.maxX) return null;
    const reading = nearestTime(props.times, t) ?? t;
    const rows = props.chart.series
      .map((metric, i) => ({ metric, i }))
      .filter(({ metric }) => metric.data.length)
      .map(({ metric, i }) => {
        const value = readings.value[i].get(reading) ?? null;
        const y = value === null ? null : yOf(value, s, i);
        return {
          key: metric.key,
          name: metric.name,
          unit: metric.unit,
          color: seriesColor(props.palette, i),
          value,
          y: y !== null && y >= s.top - 1 && y <= s.top + s.height + 1 ? y : null,
        };
      });
    return { t, x: xOf(t, s), rows };
  });

  // Keyboard: where the stretch being marked starts, and the part from there to the cursor.
  const anchorX = computed(() => {
    const t = rangeStore.anchor;
    const s = scale.value;
    if (t === null || !s) return null;
    return xOf(Math.min(Math.max(t, s.minX), s.maxX), s);
  });

  // The readings sit beside the line, on the side with room, never past the chart's edges.
  const readout = ref(null);
  const readoutWidth = ref(180);
  watch(
    at,
    () => {
      const width = readout.value?.offsetWidth;
      if (width && width !== readoutWidth.value) readoutWidth.value = width;
    },
    { flush: 'post' }
  );
  const readoutLeft = computed(() => {
    const s = scale.value;
    if (!at.value || !s) return 0;
    const w = readoutWidth.value;
    const right = at.value.x + 10;
    if (right + w <= s.boxWidth) return right;
    const left = at.value.x - 10 - w;
    if (left >= 0) return left;
    return Math.max(0, s.boxWidth - w);
  });

  // Pointer: the reading nearest to it in time (from the y-axis numbers on, nothing).
  let frame = 0;
  let pointerX = null;
  function timeAtPointer() {
    const s = scale.value;
    if (!s || pointerX === null) return null;
    const box = area.value.getBoundingClientRect();
    const f = (pointerX - box.left - s.left) / s.width;
    if (f < 0 || f > 1) return null;
    return nearestTime(props.times, s.minX + f * (s.maxX - s.minX), s.minX, s.maxX);
  }
  function followPointer() {
    frame = 0;
    const t = timeAtPointer();
    if (t === null) cursor.hide(pointerSource.value);
    else cursor.show(t, pointerSource.value);
  }
  function onPointerMove(event) {
    if (event.pointerType === 'touch') return;
    pointerX = event.clientX;
    if (!frame) frame = requestAnimationFrame(followPointer);
  }
  // A tap puts the cursor there; it stays until the next tap.
  function onPointerDown(event) {
    if (event.pointerType !== 'touch') return;
    pointerX = event.clientX;
    followPointer();
  }
  function onPointerLeave(event) {
    if (event.pointerType === 'touch') return;
    pointerX = null;
    cancelAnimationFrame(frame);
    frame = 0;
    cursor.hide(pointerSource.value);
  }

  // Keyboard: the plot is a slider over the route's readings.
  const shownTimes = () => {
    const s = scale.value;
    return s ? props.times.filter((t) => t >= s.minX && t <= s.maxX) : props.times;
  };
  function onKeydown(event) {
    const times = shownTimes();
    if (!times.length) return;
    const last = times.length - 1;
    const now = cursor.time === null ? null : nearestTime(times, cursor.time);
    const i = now === null ? -1 : times.indexOf(now);
    const page = Math.max(1, Math.round(times.length / 10));
    const moves = {
      ArrowRight: i < 0 ? 0 : i + 1,
      ArrowUp: i < 0 ? 0 : i + 1,
      ArrowLeft: i < 0 ? last : i - 1,
      ArrowDown: i < 0 ? last : i - 1,
      PageUp: i + page,
      PageDown: i - page,
      Home: 0,
      End: last,
    };
    // Enter marks where a stretch starts, Enter again where it ends; that picks it.
    if (event.key === 'Enter' && cursor.time !== null) {
      event.preventDefault();
      const start = rangeStore.anchor;
      if (start === null) {
        rangeStore.setAnchor(cursor.time);
      } else {
        rangeStore.setAnchor(null);
        if (start !== cursor.time) {
          pick(Math.min(start, cursor.time), Math.max(start, cursor.time), 'keys');
        }
      }
      return;
    }
    // Escape: first the stretch start, then the moment pointed at, then the picked stretch
    // (the replay's moment stays).
    if (event.key === 'Escape') {
      if (rangeStore.anchor !== null) rangeStore.setAnchor(null);
      else if (cursor.pointing) cursor.hide();
      else if (rangeStore.range) rangeStore.clear();
      else return;
      event.preventDefault();
      return;
    }
    if (!(event.key in moves)) return;
    event.preventDefault();
    cursor.show(times[Math.min(last, Math.max(0, moves[event.key]))], keysSource.value);
  }
  // Away from the chart: no cursor, and no stretch left half marked.
  const onBlur = () => {
    cursor.hide(keysSource.value);
    rangeStore.setAnchor(null);
  };
  const keysHelp = computed(() => t('chart.keys'));

  // On a narrow chart the readings leave out the names: the legend right above has them,
  // with the same colour keys.
  const COMPACT_PX = 480;

  const label = computed(() => t('chart.label', { title: props.label }));
  const valueText = computed(() => {
    if (!at.value) return t('chart.noMoment');
    const parts = at.value.rows.map(
      (row) =>
        `${row.name} ${row.value === null ? t('chart.noReading') : formatValue(row.value)}${
          row.value !== null && row.unit ? ' ' + row.unit : ''
        }`
    );
    const start = rangeStore.anchor;
    const marking = start === null ? '' : `. ${t('chart.marking', { time: formatClock(start) })}`;
    return `${formatClock(at.value.t)}: ${parts.join(', ')}${marking}`;
  });
</script>

<template>
  <div class="gq-chart" :data-chart="chart.id">
    <div
      ref="area"
      class="relative h-[200px] rounded-sm sm:h-[240px]"
      role="slider"
      tabindex="0"
      :aria-label="label"
      :aria-description="keysHelp"
      :aria-valuemin="times[0]"
      :aria-valuemax="times[times.length - 1]"
      :aria-valuenow="at ? at.t : times[0]"
      :aria-valuetext="valueText"
      aria-orientation="horizontal"
      @pointermove="onPointerMove"
      @pointerdown="onPointerDown"
      @pointerleave="onPointerLeave"
      @keydown="onKeydown"
      @blur="onBlur"
    >
      <p
        v-if="!chart.series.some((s) => s.data.length)"
        class="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center text-sm text-subtle"
        data-chart-empty
      >
        {{ t('chart.noneHasReading') }}
      </p>
      <VueApexCharts
        v-if="near"
        ref="plot"
        width="100%"
        height="100%"
        type="line"
        :options="options"
        :series="series"
        @mounted="onUpdated"
        @updated="onUpdated"
        @zoomed="onZoomed"
        @scrolled="onScrolled"
        @before-reset-zoom="onResetZoom"
      />
      <div
        v-if="anchorX !== null"
        class="pointer-events-none absolute"
        data-anchor
        aria-hidden="true"
        :style="{ top: `${scale.top}px`, height: `${scale.height}px`, left: '0px', width: '100%' }"
      >
        <div
          v-if="at"
          class="absolute inset-y-0 bg-accent/10"
          :style="{ left: `${Math.min(anchorX, at.x)}px`, width: `${Math.abs(at.x - anchorX)}px` }"
        />
        <div
          class="absolute inset-y-0 border-l border-dashed border-accent"
          :style="{ left: `${anchorX}px` }"
        />
      </div>
      <div v-if="at" class="pointer-events-none absolute inset-0" data-cursor aria-hidden="true">
        <div
          class="absolute w-px bg-subtle"
          :style="{ left: `${at.x}px`, top: `${scale.top}px`, height: `${scale.height}px` }"
        />
        <template v-for="row in at.rows" :key="row.key">
          <span
            v-if="row.y !== null"
            class="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            :style="{
              left: `${at.x}px`,
              top: `${row.y}px`,
              background: row.color,
              boxShadow: '0 0 0 2px rgb(var(--color-surface))',
            }"
            :data-dot="row.key"
          />
        </template>
        <div
          ref="readout"
          class="gq-readout absolute"
          :class="{ 'gq-readout-compact': scale.boxWidth < COMPACT_PX }"
          :style="{
            left: `${readoutLeft}px`,
            top: `${scale.top}px`,
            maxWidth: `${scale.boxWidth}px`,
          }"
          data-readout
        >
          <div class="gq-tip">
            <div class="gq-tip-time">{{ formatClock(at.t) }}</div>
            <div v-for="row in at.rows" :key="row.key" class="gq-tip-row">
              <span class="gq-tip-key" :style="{ background: row.color }" />
              <span class="gq-tip-value" :class="{ 'gq-tip-none': row.value === null }"
                >{{ row.value === null ? '–' : formatValue(row.value)
                }}<span v-if="row.unit && row.value !== null" class="gq-tip-unit">
                  {{ row.unit }}</span
                ></span
              >
              <span class="gq-tip-name">{{ row.name }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
  /* ApexCharts' own toolbar and menu, in the theme's colours. */
  .gq-chart .apexcharts-toolbar {
    padding: 0;
  }
  /* Pointer targets of 24 px (7.3); the icons keep the size they had. */
  .gq-chart .apexcharts-toolbar > div {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    margin: 0;
    left: 0;
    transform: none;
  }
  .gq-chart .apexcharts-toolbar .apexcharts-zoomin-icon svg,
  .gq-chart .apexcharts-toolbar .apexcharts-zoomout-icon svg {
    width: 14px;
    height: 14px;
  }
  .gq-chart .apexcharts-toolbar .apexcharts-zoom-icon svg,
  .gq-chart .apexcharts-toolbar .apexcharts-reset-icon svg,
  .gq-chart .apexcharts-toolbar .apexcharts-menu-icon svg {
    width: 17px;
    height: 17px;
  }
  .gq-chart .apexcharts-toolbar .apexcharts-pan-icon svg {
    width: 15px;
    height: 15px;
  }
  .gq-chart .apexcharts-toolbar svg,
  .gq-chart .apexcharts-theme-dark .apexcharts-toolbar svg {
    fill: rgb(var(--color-subtle));
  }
  .gq-chart .apexcharts-toolbar .apexcharts-pan-icon svg {
    fill: none;
    stroke: rgb(var(--color-subtle));
  }
  .gq-chart .apexcharts-toolbar > div:hover svg {
    fill: rgb(var(--color-fg));
  }
  .gq-chart .apexcharts-toolbar .apexcharts-pan-icon:hover svg {
    fill: none;
    stroke: rgb(var(--color-fg));
  }
  .gq-chart .apexcharts-canvas .apexcharts-toolbar .apexcharts-selected svg {
    fill: rgb(var(--color-accent));
  }
  .gq-chart .apexcharts-canvas .apexcharts-toolbar .apexcharts-pan-icon.apexcharts-selected svg {
    fill: none;
    stroke: rgb(var(--color-accent));
  }
  .gq-chart .apexcharts-menu,
  .gq-chart .apexcharts-theme-dark .apexcharts-menu {
    background: rgb(var(--color-surface));
    color: rgb(var(--color-fg));
    border: 1px solid rgb(var(--color-line-strong));
    border-radius: var(--radius);
    box-shadow: var(--shadow-lg);
  }
  .gq-chart .apexcharts-menu-item:hover,
  .gq-chart .apexcharts-theme-light .apexcharts-menu-item:hover {
    background: rgb(var(--color-raised));
  }

  /* The readings at the cursor: value first, then the name; the values line up. */
  .gq-readout {
    background: rgb(var(--color-surface) / 0.96);
    color: rgb(var(--color-fg));
    border: 1px solid rgb(var(--color-line-strong));
    border-radius: var(--radius);
    box-shadow: var(--shadow-lg);
    white-space: nowrap;
  }
  .gq-tip {
    display: grid;
    grid-template-columns: 12px auto minmax(0, 1fr);
    align-items: center;
    column-gap: 8px;
    row-gap: 3px;
    padding: 7px 10px 8px;
    font-family: var(--font-sans);
    font-size: 12px;
    line-height: 16px;
  }
  .gq-tip-time {
    grid-column: 1 / -1;
    margin-bottom: 2px;
    font-family: var(--font-mono);
    font-size: 11px;
    color: rgb(var(--color-subtle));
  }
  .gq-tip-row {
    display: contents;
  }
  .gq-tip-key {
    width: 12px;
    height: 2px;
    border-radius: 1px;
  }
  .gq-tip-value {
    justify-self: end;
    font-family: var(--font-mono);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: rgb(var(--color-fg));
  }
  /* The gap between value and unit lives here, so template formatting cannot remove it. */
  .gq-tip-unit {
    margin-left: 0.3em;
    font-weight: 400;
    color: rgb(var(--color-subtle));
  }
  .gq-tip-none {
    font-weight: 400;
    color: rgb(var(--color-faint));
  }
  .gq-readout-compact .gq-tip {
    grid-template-columns: 12px auto;
  }
  .gq-readout-compact .gq-tip-name {
    display: none;
  }
  /* A long name is cut short rather than leaving the chart. */
  .gq-tip-name {
    overflow: hidden;
    text-overflow: ellipsis;
    color: rgb(var(--color-muted));
  }
</style>
