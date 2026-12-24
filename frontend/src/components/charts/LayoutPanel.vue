<script setup>
  // One chart of the layout (R9b), in a box: a header with its grip, its metrics' chips,
  // "+ metric", its units and the buttons to show it as a table (11.5), split it or take it
  // off (on a phone a ⋯ menu, with up and down in place of the grip), and under it the plot
  // or the table. While a metric is dragged the box shows whether it would take it.
  import { computed, ref } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { Check, Ellipsis, GripVertical, MoveHorizontal, Table2, Trash } from '@lucide/vue';
  import BaseMenu from '../ui/BaseMenu.vue';
  import ChartPanel from './ChartPanel.vue';
  import PanelLoad from './PanelLoad.vue';
  import PanelTable from './PanelTable.vue';
  import MetricChip from './MetricChip.vue';
  import MetricPicker from './MetricPicker.vue';
  import { seriesColor, unitGroups } from './chartTheme';
  import { MAX_METRICS, refusal } from './layouts';

  const props = defineProps({
    // { id, series: [{ key, name, unit, data }] }: one of the chart store's panelSeries
    panel: { type: Object, required: true },
    // Its place (0: the top) and how many there are.
    index: { type: Number, required: true },
    count: { type: Number, required: true },
    // Every panel, for the chips' "Move to chart n".
    panels: { type: Array, required: true },
    // The metrics with readings on this route (the chart store's available).
    available: { type: Array, required: true },
    unitOf: { type: Function, required: true },
    palette: { type: Object, required: true },
    times: { type: Array, default: () => [] },
    compact: { type: Boolean, default: false },
    // Shown as a table in place of the plot (11.5).
    table: { type: Boolean, default: false },
    // The layout's drag (layoutDrag.js).
    drag: { type: Object, required: true },
  });
  const emit = defineEmits([
    'move',
    'own',
    'remove-metric',
    'add',
    'split',
    'remove',
    'shift',
    'table',
  ]);
  const { t } = useI18n();

  const n = computed(() => props.index + 1);
  const keys = computed(() => props.panel.series.map((s) => s.key));
  const names = computed(() => props.panel.series.map((s) => s.name).join(', '));
  const label = computed(() =>
    keys.value.length
      ? t('chart.panel', { n: n.value, names: names.value })
      : t('chart.panelEmpty', { n: n.value })
  );
  const groups = computed(() => unitGroups(props.panel.series));
  const units = computed(() =>
    groups.value
      .map((g) => g.unit)
      .filter(Boolean)
      .join(' · ')
  );
  const twoUnits = computed(() => groups.value.length > 1);

  const asLayout = (panel) => ({ metrics: panel.series.map((s) => s.key) });
  // For a chip's menu: the other charts, and whether each would take it.
  const targetsFor = (key) =>
    props.panels
      .map((panel, i) => ({ panel, i }))
      .filter(({ panel }) => panel.id !== props.panel.id)
      .map(({ panel, i }) => ({
        id: panel.id,
        n: i + 1,
        names: panel.series.map((s) => s.name).join(', ') || t('chart.panelEmpty', { n: i + 1 }),
        refused: refusal(asLayout(panel), key, props.unitOf),
        count: MAX_METRICS,
      }));

  // For "+ metric": the route's metrics not on this chart yet.
  const options = computed(() =>
    props.available
      .filter((metric) => !keys.value.includes(metric.key))
      .map((metric) => {
        const at = props.panels.findIndex((panel) =>
          panel.series.some((s) => s.key === metric.key)
        );
        return {
          ...metric,
          n: at < 0 ? null : at + 1,
          refused: refusal(asLayout(props.panel), metric.key, props.unitOf),
          count: MAX_METRICS,
        };
      })
  );

  // The drag going on, as it touches this panel.
  const dragging = computed(() => props.drag.state.active);
  const target = computed(() => {
    const at = props.drag.state.target;
    return dragging.value && at?.kind === 'panel' && at.id === props.panel.id ? at : null;
  });
  const insertOf = (key) => {
    const at = target.value;
    if (!at || at.refused) return null;
    if (at.before === key) return 'before';
    if (at.before === null && at.last === key) return 'after';
    return null;
  };
  const lifted = computed(
    () =>
      dragging.value && props.drag.state.kind === 'panel' && props.drag.state.id === props.panel.id
  );
  const line = computed(() => {
    const at = props.drag.state.target;
    if (!dragging.value || at?.kind !== 'place') return null;
    if (at.index === props.index) return 'before';
    if (at.index === props.count && props.index === props.count - 1) return 'after';
    return null;
  });

  function beginPanelDrag(event) {
    props.drag.begin(event, { kind: 'panel', id: props.panel.id, label: label.value });
  }
  // The grip and the keyboard: up and down move the chart a place.
  function onGripKey(event) {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      emit('shift', event.key === 'ArrowUp' ? -1 : 1);
    }
  }

  // "Add chart" opens the new chart's "+ metric" at once.
  const picker = ref(null);
  defineExpose({ openPicker: () => picker.value?.show() });

  const iconButton =
    'flex h-8 w-8 shrink-0 items-center justify-center rounded border border-line text-muted transition-colors hover:border-line-strong hover:bg-raised hover:text-fg';
  const menuItem =
    'flex w-full px-3 py-2 text-left text-sm text-fg-secondary hover:bg-raised hover:text-fg focus:bg-raised focus:text-fg focus:outline-none';
</script>

<template>
  <section
    :aria-label="label"
    class="gq-panel relative flex flex-col gap-2 rounded-[5px] border p-2 pb-2.5 transition-colors"
    :class="[
      target
        ? target.refused
          ? 'border-dashed border-danger/70'
          : 'border-accent bg-accent/5'
        : 'border-line',
      { 'opacity-50': lifted },
      line && `gq-line-${line}`,
    ]"
    :data-layout-panel="panel.id"
    :data-drop-state="target ? (target.refused ? 'refused' : 'ok') : undefined"
  >
    <div class="flex items-start gap-1.5">
      <button
        v-if="!compact"
        type="button"
        class="flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-sm text-faint hover:text-muted"
        :aria-label="t('chart.reorder', { n })"
        :aria-description="t('chart.reorderKeys')"
        :title="t('chart.reorder', { n })"
        data-grip
        @pointerdown="beginPanelDrag"
        @keydown="onGripKey"
      >
        <GripVertical class="h-[18px] w-[18px]" aria-hidden="true" />
      </button>

      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        <ul v-if="panel.series.length" class="contents" :aria-label="t('chart.metrics')">
          <MetricChip
            v-for="(metric, i) in panel.series"
            :key="metric.key"
            :metric="metric"
            :color="seriesColor(palette, i)"
            :panel-id="panel.id"
            :show-unit="twoUnits"
            :compact="compact"
            :targets="targetsFor(metric.key)"
            :can-go-own="panel.series.length > 1"
            :drag="drag"
            :lifted="dragging && drag.state.key === metric.key"
            :insert="insertOf(metric.key)"
            @move="emit('move', metric.key, $event)"
            @own="emit('own', metric.key)"
            @remove="emit('remove-metric', metric.key)"
          />
        </ul>
        <MetricPicker
          ref="picker"
          :panel-id="panel.id"
          :n="n"
          :options="options"
          :compact="compact"
          @pick="emit('add', $event)"
        />
      </div>

      <template v-if="!compact">
        <span
          v-if="units"
          class="mx-1.5 mt-2 whitespace-nowrap font-mono text-xs text-muted"
          data-units
          >{{ units }}</span
        >
        <button
          v-if="panel.series.length"
          type="button"
          :class="[
            iconButton,
            table && 'border-accent/60 bg-accent/10 text-accent hover:text-accent',
          ]"
          :aria-pressed="table"
          :aria-label="t('chart.asTable')"
          :title="t('chart.asTable')"
          data-table-toggle
          @click="emit('table', !table)"
        >
          <Table2 class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          v-if="panel.series.length > 1"
          type="button"
          :class="iconButton"
          :aria-label="t('chart.split')"
          :title="t('chart.split')"
          data-split
          @click="emit('split')"
        >
          <MoveHorizontal class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          :class="iconButton"
          :aria-label="t('chart.remove')"
          :title="t('chart.remove')"
          data-remove-chart
          @click="emit('remove')"
        >
          <Trash class="h-4 w-4" aria-hidden="true" />
        </button>
      </template>
      <BaseMenu v-else :label="t('chart.options', { n })" panel-class="w-56" initial-focus="first">
        <template #trigger="{ attrs }">
          <button
            v-bind="attrs"
            type="button"
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted hover:bg-raised hover:text-fg"
            :aria-label="t('chart.options', { n })"
            data-chart-menu
          >
            <Ellipsis class="h-4 w-4" aria-hidden="true" />
          </button>
        </template>
        <template #default="{ close }">
          <button
            v-if="index > 0"
            type="button"
            role="menuitem"
            :class="menuItem"
            data-move-up
            @click="(close(), emit('shift', -1))"
          >
            {{ t('chart.moveUp') }}
          </button>
          <button
            v-if="index < count - 1"
            type="button"
            role="menuitem"
            :class="menuItem"
            data-move-down
            @click="(close(), emit('shift', 1))"
          >
            {{ t('chart.moveDown') }}
          </button>
          <button
            v-if="panel.series.length"
            type="button"
            role="menuitemcheckbox"
            :aria-checked="table"
            :class="[menuItem, 'items-center gap-2']"
            data-table-toggle
            @click="(close(), emit('table', !table))"
          >
            <span class="flex-1">{{ t('chart.asTable') }}</span>
            <Check v-if="table" class="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          </button>
          <button
            v-if="panel.series.length > 1"
            type="button"
            role="menuitem"
            :class="menuItem"
            data-split
            @click="(close(), emit('split'))"
          >
            {{ t('chart.split') }}
          </button>
          <button
            type="button"
            role="menuitem"
            :class="menuItem"
            data-remove-chart
            @click="(close(), emit('remove'))"
          >
            {{ t('chart.remove') }}
          </button>
        </template>
      </BaseMenu>
    </div>

    <PanelLoad
      v-if="panel.series.length && panel.load && panel.load.state !== 'ready'"
      :load="panel.load"
      :label="names"
    />
    <PanelTable
      v-else-if="panel.series.length && table"
      :chart="panel"
      :label="names"
      :palette="palette"
    />
    <ChartPanel
      v-else-if="panel.series.length"
      :chart="panel"
      :label="names"
      :palette="palette"
      :times="times"
    />
    <p
      v-else
      class="flex h-[120px] items-center justify-center rounded-sm border border-dashed border-line text-sm text-subtle"
      data-panel-empty
    >
      {{ t('chart.emptyPanel') }}
    </p>
  </section>
</template>

<style>
  /* Where a dragged chart would land: a line in the gap above this one (or below the last). */
  .gq-line-before::before,
  .gq-line-after::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    height: 2px;
    border-radius: 1px;
    background: rgb(var(--color-accent));
  }
  .gq-line-before::before {
    top: -8px;
  }
  .gq-line-after::after {
    bottom: -8px;
  }
</style>
