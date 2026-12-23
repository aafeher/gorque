<script setup>
  // A chart whose readings are not all in yet (R14), in place of its plot and of its size:
  // how many of them have come, or that it waits for the charts above it, or that loading
  // stopped (with "Try again").
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { numberFormat } from '@/i18n/locale';
  import { useMapStore } from '@/stores/mapStore';
  import BaseProgress from '../ui/BaseProgress.vue';

  const props = defineProps({
    // routeLoad.js panelLoad(): { state, loaded, total, place }
    load: { type: Object, required: true },
    // The chart's metrics' names, for its progress bar's name.
    label: { type: String, required: true },
  });

  const { t } = useI18n();
  const mapStore = useMapStore();
  const whole = numberFormat({ maximumFractionDigits: 0 });
  const text = computed(() => {
    const { state, loaded, total, place } = props.load;
    if (state === 'failed') return t('chart.panelFailed');
    if (state === 'queued') return place ? t('chart.queued') : t('chart.queuedNext');
    return loaded
      ? t('chart.loadingPoints', { loaded: whole.format(loaded), total: whole.format(total) })
      : t('chart.loadingAll', { total: whole.format(total) }, total);
  });
  const value = computed(() =>
    props.load.loaded && props.load.total ? props.load.loaded / props.load.total : null
  );
</script>

<template>
  <div
    class="relative flex h-[200px] flex-col items-center justify-center gap-2 rounded-sm sm:h-[240px]"
    :data-panel-load="load.state"
    :data-panel-place="load.state === 'queued' ? load.place : undefined"
  >
    <!-- The plot's grid lines, so the chart's place reads as one. -->
    <span class="absolute inset-x-0 top-1.5 border-t border-line" aria-hidden="true"></span>
    <span class="absolute inset-x-0 top-1/2 border-t border-line" aria-hidden="true"></span>
    <span class="absolute inset-x-0 bottom-1.5 border-t border-line" aria-hidden="true"></span>

    <!-- Over the middle line, on the card's colour. -->
    <div class="relative flex flex-col items-center gap-2 bg-surface px-4 py-2">
      <template v-if="load.state === 'loading'">
        <p class="font-mono text-xs text-fg-secondary" aria-hidden="true">{{ text }}</p>
        <BaseProgress
          :label="t('chart.panelLoading', { names: label })"
          :value="value"
          :value-text="text"
          size="lg"
          class="w-[180px] max-w-full"
        />
      </template>
      <template v-else-if="load.state === 'queued'">
        <p class="font-mono text-xs text-fg-secondary">{{ text }}</p>
        <span class="h-[3px] w-[180px] max-w-full rounded-sm bg-line" aria-hidden="true"></span>
      </template>
      <template v-else>
        <p class="text-xs text-fg-secondary">{{ text }}</p>
        <button
          type="button"
          class="min-h-[24px] px-1 text-[13px] font-medium text-accent hover:underline"
          data-panel-retry
          @click="mapStore.retry()"
        >
          {{ t('common.tryAgain') }}
        </button>
      </template>
    </div>
  </div>
</template>
