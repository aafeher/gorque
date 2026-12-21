<script setup>
  import { computed, nextTick, reactive, ref } from 'vue';
  import VueApexCharts from 'vue3-apexcharts';
  import { chartOptions, seriesColor, sharedUnit } from './chartTheme';

  const props = defineProps({
    // { id, title, series: [{ key, name, unit, data }] } from the chart store
    chart: { type: Object, required: true },
    // readChartPalette() of the current theme, plus { dark }
    palette: { type: Object, required: true },
  });

  const titleId = computed(() => `chart-${props.chart.id}-title`);
  const unit = computed(() => sharedUnit(props.chart.series));

  // Metrics switched off in the legend, by key. Kept while the panel stays, also across routes.
  const hidden = reactive(new Set());
  const isShown = (s) => !hidden.has(s.key);
  const plot = ref(null);
  async function toggle(s) {
    // ApexCharts goes back to the whole route when its series change; keep a zoom.
    const w = plot.value?.chart?.w;
    const zoom = w?.globals.zoomed ? [w.globals.minX, w.globals.maxX] : null;
    if (hidden.has(s.key)) hidden.delete(s.key);
    else hidden.add(s.key);
    if (!zoom) return;
    await nextTick();
    plot.value?.chart?.zoomX(...zoom);
  }

  // The options follow the theme and the data only: new options would undo a zoom, so
  // switching a metric off changes the series alone.
  const options = computed(() =>
    chartOptions({
      chart: props.chart,
      palette: props.palette,
      isDark: props.palette.dark,
      isShown: (i) => isShown(props.chart.series[i]),
    })
  );
  // A metric switched off keeps its place (and so its colour) with no points.
  const series = computed(() =>
    props.chart.series.map((s) => ({ name: s.name, data: isShown(s) ? s.data : [] }))
  );

  const label = computed(
    () =>
      `${props.chart.title} over time: ` +
      props.chart.series
        .filter((s) => s.data.length && isShown(s))
        .map((s) => s.name)
        .join(', ')
  );
</script>

<template>
  <section :aria-labelledby="titleId" class="gq-chart" :data-chart="chart.id">
    <header class="flex flex-wrap items-baseline gap-x-4 gap-y-1.5">
      <h3 :id="titleId" class="text-[13px] font-semibold text-fg">{{ chart.title }}</h3>
      <ul class="flex flex-wrap items-center gap-x-1 gap-y-0.5" aria-label="Metrics">
        <li v-for="(s, i) in chart.series" :key="s.key">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-sm px-1.5 py-0.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-default"
            :class="
              !s.data.length
                ? 'text-faint'
                : isShown(s)
                  ? 'text-muted hover:bg-raised hover:text-fg'
                  : 'text-faint hover:bg-raised hover:text-muted'
            "
            :aria-pressed="s.data.length ? String(isShown(s)) : undefined"
            :disabled="!s.data.length"
            :title="
              !s.data.length
                ? 'No readings on this route'
                : isShown(s)
                  ? `Hide ${s.name}`
                  : `Show ${s.name}`
            "
            :data-metric="s.key"
            @click="toggle(s)"
          >
            <span
              class="h-0.5 w-3 shrink-0 rounded-full"
              :style="{ background: seriesColor(palette, i) }"
              :class="{ 'opacity-25': !s.data.length || !isShown(s) }"
              aria-hidden="true"
            />
            <span :class="{ 'line-through decoration-faint': s.data.length && !isShown(s) }">{{
              s.name
            }}</span>
            <span v-if="s.unit && !unit" class="font-mono text-[11px] text-subtle">{{
              s.unit
            }}</span>
            <span v-if="!s.data.length" class="text-[11px]">· no data</span>
          </button>
        </li>
      </ul>
    </header>
    <div class="mt-2 h-[240px] sm:h-[280px]" role="img" :aria-label="label">
      <VueApexCharts
        ref="plot"
        width="100%"
        height="100%"
        type="line"
        :options="options"
        :series="series"
      />
    </div>
  </section>
</template>

<style>
  /* ApexCharts' own toolbar, menu and tooltip, in the theme's colours. */
  .gq-chart .apexcharts-toolbar {
    padding: 0;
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

  .gq-chart .apexcharts-tooltip.apexcharts-theme-light,
  .gq-chart .apexcharts-tooltip.apexcharts-theme-dark {
    background: rgb(var(--color-surface));
    color: rgb(var(--color-fg));
    border: 1px solid rgb(var(--color-line-strong));
    border-radius: var(--radius);
    box-shadow: var(--shadow-lg);
  }
  /* Value first, then the name; the values line up in one column. */
  .gq-tip {
    display: grid;
    grid-template-columns: 12px auto auto;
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
  .gq-tip-unit {
    font-weight: 400;
    color: rgb(var(--color-subtle));
  }
  .gq-tip-none {
    font-weight: 400;
    color: rgb(var(--color-faint));
  }
  .gq-tip-name {
    color: rgb(var(--color-muted));
  }
</style>
