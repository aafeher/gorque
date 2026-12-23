<script setup>
  // A metric's chip in a chart's header (R9b): its colour key and name, dragged to another
  // chart or to the zone for a chart of its own (layoutDrag.js), × to take it off. A click,
  // Enter or a tap opens its menu with the same moves, for the keyboard and for anyone who
  // would rather not drag.
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { X } from '@lucide/vue';
  import BaseMenu from '../ui/BaseMenu.vue';

  const props = defineProps({
    // { key, name, unit, data } of the chart store's panelSeries
    metric: { type: Object, required: true },
    color: { type: String, required: true },
    panelId: { type: String, required: true },
    // With two units on the chart the chip says which is its own.
    showUnit: { type: Boolean, default: false },
    compact: { type: Boolean, default: false },
    // The other charts: [{ id, n, names, refused }], refused: 'full' | 'units' | null.
    targets: { type: Array, default: () => [] },
    // False when it is the chart's only metric: it has a chart of its own already.
    canGoOwn: { type: Boolean, default: true },
    // The layout's drag (layoutDrag.js) and where it stands.
    drag: { type: Object, required: true },
    lifted: { type: Boolean, default: false },
    // Where a dragged chip would land: before this one, or after it (the last one).
    insert: { type: String, default: null },
  });
  const emit = defineEmits(['move', 'own', 'remove']);
  const { t } = useI18n();

  // Readings on the route: here, or on their way (R14).
  const hasData = computed(() => props.metric.data.length > 0 || !!props.metric.present);
  const reason = (target) =>
    target.refused === 'full'
      ? t('chart.full', { n: target.count })
      : target.refused === 'units'
        ? t('chart.units')
        : '';

  function begin(event) {
    props.drag.begin(event, {
      kind: 'metric',
      key: props.metric.key,
      from: props.panelId,
      label: props.metric.name,
    });
  }
  // A click right after a drag is the end of the drag, not one on the chip.
  const triggerOf = (attrs) => ({
    ...attrs,
    onClick: (event) => {
      if (!props.drag.tookClick()) attrs.onClick(event);
    },
  });
  function choose(close, run) {
    close();
    run();
  }
</script>

<template>
  <li
    class="gq-chip relative max-w-full"
    :class="insert && `gq-insert-${insert}`"
    :data-chip="metric.key"
    :data-metric="metric.key"
    :data-empty="hasData ? undefined : ''"
  >
    <BaseMenu :label="t('chart.chip', { name: metric.name })" align="auto" panel-class="w-72">
      <template #trigger="{ attrs }">
        <span
          class="flex items-center rounded-[3px] border border-line-strong bg-raised transition-opacity"
          :class="[compact ? 'h-[30px] text-xs' : 'h-8 text-[13px]', { 'opacity-40': lifted }]"
        >
          <button
            v-bind="triggerOf(attrs)"
            type="button"
            class="flex h-full min-w-0 cursor-grab select-none items-center gap-2 rounded-l-[3px] pl-2.5 pr-1 focus-visible:outline-offset-0"
            :class="hasData ? 'text-fg' : 'text-muted'"
            :title="hasData ? metric.name : t('chart.noReadings')"
            @pointerdown="begin"
            @touchmove="drag.holdScroll"
            @contextmenu.prevent
          >
            <span
              class="h-0.5 w-3 shrink-0 rounded-full"
              :class="{ 'opacity-25': !hasData }"
              :style="{ background: color }"
              aria-hidden="true"
            />
            <span class="truncate">{{ metric.name }}</span>
            <span v-if="showUnit && metric.unit" class="font-mono text-[11px] text-subtle">{{
              metric.unit
            }}</span>
            <span v-if="!hasData" class="whitespace-nowrap text-[11px]">{{
              t('chart.noData')
            }}</span>
          </button>
          <button
            type="button"
            class="mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-muted hover:bg-raised-hover hover:text-fg"
            :aria-label="t('chart.removeMetric', { name: metric.name })"
            :title="t('chart.removeMetric', { name: metric.name })"
            data-chip-remove
            @click="emit('remove')"
          >
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </span>
      </template>

      <template #default="{ close }">
        <p class="truncate px-3 pb-1 pt-1.5 text-xs font-medium text-subtle" aria-hidden="true">
          {{ metric.name }}
        </p>
        <button
          v-for="target in targets"
          :key="target.id"
          type="button"
          role="menuitem"
          class="flex w-full flex-col items-start px-3 py-2 text-left text-sm focus:outline-none"
          :class="
            target.refused
              ? 'cursor-default text-faint'
              : 'text-fg-secondary hover:bg-raised hover:text-fg focus:bg-raised focus:text-fg'
          "
          :aria-disabled="target.refused ? 'true' : undefined"
          :data-move-to="target.id"
          @click="!target.refused && choose(close, () => emit('move', target.id))"
        >
          <span>{{ t('chart.moveTo', { n: target.n }) }}</span>
          <span class="w-full truncate text-xs" :class="target.refused ? '' : 'text-subtle'">{{
            target.refused ? reason(target) : target.names
          }}</span>
        </button>
        <button
          v-if="canGoOwn"
          type="button"
          role="menuitem"
          class="flex w-full px-3 py-2 text-left text-sm text-fg-secondary hover:bg-raised hover:text-fg focus:bg-raised focus:text-fg focus:outline-none"
          data-move-own
          @click="choose(close, () => emit('own'))"
        >
          {{ t('chart.ownChart') }}
        </button>
        <div class="my-1 border-t border-line" role="none" />
        <button
          type="button"
          role="menuitem"
          class="flex w-full px-3 py-2 text-left text-sm text-fg-secondary hover:bg-raised hover:text-fg focus:bg-raised focus:text-fg focus:outline-none"
          data-move-remove
          @click="choose(close, () => emit('remove'))"
        >
          {{ t('chart.removeFrom') }}
        </button>
      </template>
    </BaseMenu>
  </li>
</template>

<style>
  /* Long-pressing a chip on a phone neither selects its words nor opens the callout. */
  .gq-chip button {
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
  }
  /* Where a dragged chip would land: a line in the gap beside this one. */
  .gq-insert-before::before,
  .gq-insert-after::after {
    content: '';
    position: absolute;
    top: 3px;
    bottom: 3px;
    width: 2px;
    border-radius: 1px;
    background: rgb(var(--color-accent));
  }
  .gq-insert-before::before {
    left: -4px;
  }
  .gq-insert-after::after {
    right: -4px;
  }
</style>
