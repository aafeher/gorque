<script setup>
  // A chart of the layout whose readings are on the way: its metrics (the layout knows them
  // already) and a plot area of the real size, so nothing jumps when the chart comes.
  import { useI18n } from 'vue-i18n';
  import BaseProgress from '../ui/BaseProgress.vue';
  import { seriesColor } from './chartTheme';

  defineProps({
    // { id, series: [{ key, name }] }: one of the chart store's panelSeries.
    panel: { type: Object, required: true },
    palette: { type: Object, required: true },
  });
  const { t } = useI18n();
</script>

<template>
  <section
    class="flex flex-col gap-2 rounded-[5px] border border-line p-2 pb-2.5"
    :data-chart-placeholder="panel.id"
  >
    <ul class="flex flex-wrap items-center gap-1.5" :aria-label="t('chart.metrics')">
      <li
        v-for="(metric, i) in panel.series"
        :key="metric.key"
        class="flex h-8 items-center gap-2 rounded-[3px] border border-line px-2.5 text-[13px] text-faint"
      >
        <span
          class="h-0.5 w-3 shrink-0 rounded-full opacity-50"
          :style="{ background: seriesColor(palette, i) }"
          aria-hidden="true"
        />
        {{ metric.name }}
      </li>
    </ul>
    <div
      class="flex h-[200px] flex-col items-center justify-center gap-2.5 rounded-sm border border-dashed border-line sm:h-[240px]"
    >
      <p class="text-xs text-subtle">{{ t('chart.loadingReadings') }}</p>
      <BaseProgress :label="t('chart.loadingReadings')" class="w-32" />
    </div>
  </section>
</template>
