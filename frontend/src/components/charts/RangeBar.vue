<script setup>
  import { computed, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { X } from '@lucide/vue';
  import BaseButton from '@/components/ui/BaseButton.vue';
  import { useRangeStore } from '@/stores/rangeStore';
  import { rangeFigures } from '@/components/routes/routeRange';
  import { formatClock } from './chartTheme';

  // The stretch picked on a chart (6.3): its time, distance and speeds, and a way back to
  // the whole route.
  defineOptions({ inheritAttrs: false });
  const props = defineProps({
    // The route's records (GET /data), to work out the stretch's figures.
    data: { type: Object, default: () => ({}) },
  });

  const { t } = useI18n();
  const rangeStore = useRangeStore();
  const range = computed(() => rangeStore.range);
  const figures = computed(() =>
    range.value ? rangeFigures(props.data, range.value.from, range.value.to) : []
  );

  // Said by a screen reader once picked, not every frame while it is dragged along.
  const spoken = ref('');
  watch(range, (now) => {
    if (!now) spoken.value = spoken.value ? t('chart.wholeRoute') : '';
    else if (now.how !== 'pan') {
      spoken.value = t('chart.stretchSpoken', {
        from: formatClock(now.from),
        to: formatClock(now.to),
      });
    }
  });
</script>

<template>
  <p class="sr-only" aria-live="polite" data-range-spoken>{{ spoken }}</p>
  <div
    v-if="range"
    v-bind="$attrs"
    class="flex flex-wrap items-center gap-x-5 gap-y-2 rounded border border-accent/40 bg-accent/5 py-1.5 pl-3 pr-1.5"
    role="region"
    :aria-label="t('chart.stretch')"
    data-range
  >
    <p class="flex items-baseline gap-2">
      <span class="text-xs font-medium text-fg-secondary">{{ t('chart.stretch') }}</span>
      <span class="font-mono text-[13px] text-fg"
        >{{ formatClock(range.from) }} – {{ formatClock(range.to) }}</span
      >
    </p>
    <dl class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
      <div
        v-for="tile in figures"
        :key="tile.id"
        class="flex items-baseline gap-1.5"
        :data-figure="tile.id"
      >
        <dt class="text-xs text-subtle">{{ tile.label }}</dt>
        <dd class="font-mono text-[13px] text-fg">
          <span v-for="(part, i) in tile.parts" :key="i" :class="{ 'ml-1': i }"
            >{{ part.value
            }}<span v-if="part.unit" class="ml-0.5 text-[11px] text-subtle">{{
              part.unit
            }}</span></span
          >
        </dd>
      </div>
    </dl>
    <BaseButton variant="ghost" size="sm" :icon="X" class="ml-auto" @click="rangeStore.clear()">
      {{ t('chart.wholeRoute') }}
    </BaseButton>
  </div>
</template>
