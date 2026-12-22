<script setup>
  // A chart whose readings are on the way: its title and metrics (from the chart settings,
  // already known) and a plot area of the real size, so nothing jumps when the chart comes.
  import BaseProgress from '../ui/BaseProgress.vue';
  import { seriesColor } from './chartTheme';

  defineProps({
    // A chart setting: { id, title, variables: [{ key, name, unit }] }.
    chart: { type: Object, required: true },
    palette: { type: Object, required: true },
  });
</script>

<template>
  <section class="gq-chart-placeholder" :data-chart-placeholder="chart.id">
    <header class="flex flex-wrap items-baseline gap-x-4 gap-y-1.5">
      <h3 class="text-[13px] font-semibold text-fg">{{ chart.title }}</h3>
      <ul class="flex flex-wrap items-center gap-x-1 gap-y-0.5" aria-label="Metrics">
        <li
          v-for="(variable, i) in chart.variables || []"
          :key="variable.key"
          class="inline-flex items-center gap-1.5 px-1.5 py-0.5 text-xs text-faint"
        >
          <span
            class="h-0.5 w-3 shrink-0 rounded-full opacity-50"
            :style="{ background: seriesColor(palette, i) }"
            aria-hidden="true"
          />
          {{ variable.name }}
        </li>
      </ul>
    </header>
    <div
      class="mt-2 flex h-[240px] flex-col items-center justify-center gap-2.5 rounded-sm border border-dashed border-line sm:h-[280px]"
    >
      <p class="text-xs text-subtle">Loading readings…</p>
      <BaseProgress label="Loading readings" class="w-32" />
    </div>
  </section>
</template>
