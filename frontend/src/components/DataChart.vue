<script setup>
  // The route's charts (R9b): a header with the layout menu and "Add chart", the picked
  // stretch, then the layout's charts, each a box with its metrics' chips over its plot, and
  // a zone to drop a metric on for a chart of its own. A metric moves by drag (a long press
  // on a phone) or from its chip's menu; a chart by its grip, the arrow keys on it, or its ⋯
  // menu on a phone. Every change is kept as the custom layout (layoutStore).
  import { computed, nextTick, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { ChartLine, Move, Plus } from '@lucide/vue';
  import { useChartStore } from '@/stores/chartStore';
  import { useLayoutStore } from '@/stores/layoutStore';
  import { useToastStore } from '@/stores/toastStore';
  import { useTheme } from '@/composables/useTheme';
  import { useMediaQuery } from '@/composables/useMediaQuery';
  import { useCursorStore } from '@/stores/cursorStore';
  import { useRangeStore } from '@/stores/rangeStore';
  import LayoutPanel from './charts/LayoutPanel.vue';
  import LayoutMenu from './charts/LayoutMenu.vue';
  import RangeBar from './charts/RangeBar.vue';
  import ChartPlaceholder from './charts/ChartPlaceholder.vue';
  import BaseAlert from './ui/BaseAlert.vue';
  import BaseEmptyState from './ui/BaseEmptyState.vue';
  import { readChartPalette } from './charts/chartTheme';
  import { useLayoutDrag } from './charts/layoutDrag';
  import {
    MAX_METRICS,
    addPanel,
    moveMetric,
    movePanel,
    refusal,
    removeMetric,
    removePanel,
    sameLayout,
    splitOff,
    splitPanel,
  } from './charts/layouts';

  const props = defineProps({
    selectedDeviceId: {
      type: String,
      required: false,
      default: '',
    },
    // Session ids come from the API as strings ("1750502659999").
    selectedSessionId: {
      type: [String, Number],
      required: false,
      default: null,
    },
  });

  const { t } = useI18n();
  const chartStore = useChartStore();
  const layout = useLayoutStore();
  const toasts = useToastStore();
  const theme = useTheme();
  const cursor = useCursorStore();
  const rangeStore = useRangeStore();
  // A phone's width: the chips' header in one row with a ⋯ menu (R11).
  const compact = useMediaQuery('(max-width: 639px)');
  // A finger: the drop zone says to long-press.
  const coarse = useMediaQuery('(pointer: coarse)');

  // The theme's colours and fonts. Read again after a theme change (also a system one) has
  // switched the class on <html>, so the new values are in effect.
  const readPalette = () => ({ ...readChartPalette(), dark: theme.isDark.value });
  const palette = ref(readPalette());
  watch(theme.isDark, () => (palette.value = readPalette()), { flush: 'post' });

  // loading: each chart's frame, until the route's fields are known; then each chart says
  // how far its own readings are (R14). error: the page says why (RouteLoadError), the
  // charts just wait; empty: a route without records.
  const state = computed(() => {
    const asked =
      chartStore.currentDeviceId === props.selectedDeviceId &&
      chartStore.currentSessionId === props.selectedSessionId;
    if (chartStore.loading || chartStore.configLoading) return 'loading';
    if (chartStore.error) return 'error';
    if (!asked || !chartStore.initialized) return 'loading';
    return chartStore.presentKeys.size ? 'ready' : 'empty';
  });
  const ready = computed(() => state.value === 'ready');
  // Without the server's list of metrics the ready-made layouts still work, and the page
  // says why "+ metric" offers so few.
  const configFailed = computed(
    () => !!chartStore.configError && !chartStore.configLoaded && !chartStore.configLoading
  );

  watch(
    () => [props.selectedDeviceId, props.selectedSessionId],
    ([deviceId, sessionId]) => {
      // A moment or a stretch of the route left behind means nothing on the next one; a new
      // route opens with the default layout.
      cursor.hide();
      rangeStore.clear();
      layout.openRoute();
      if (deviceId && sessionId) chartStore.fetchChartData(deviceId, sessionId);
    },
    { immediate: true }
  );

  const panels = computed(() => chartStore.panelSeries);
  const unitOf = chartStore.unitOf;
  const nameOf = (key) => chartStore.metricOf(key).name;

  // Said to screen readers after a change: a polite live region, emptied first so the same
  // words twice are said twice.
  const spoken = ref('');
  function say(words) {
    spoken.value = '';
    nextTick(() => (spoken.value = words));
  }

  // After a change made from a menu or a button the focus goes where the thing went.
  function focusLater(selector) {
    nextTick(() => document.querySelector(selector)?.focus());
  }
  const chipButton = (key) => `[data-chip="${key}"] [aria-haspopup="menu"]`;
  const placeOf = (key) => layout.panels.findIndex((panel) => panel.metrics.includes(key)) + 1;

  /**
   * A change from layouts.js, shown at once and kept as the custom layout. The first change of
   * a ready-made layout says it became the custom one (with Undo); toast: other words for that.
   */
  function commit(next, { toast } = {}) {
    if (!next || sameLayout(next, layout.panels)) return false;
    const done = layout.change(next);
    if (!done) return false;
    const message =
      toast ||
      (done.before.current !== 'custom' && (done.replaced ? 'chart.savedReplaced' : 'chart.saved'));
    if (message) {
      toasts.show({
        id: 'chart-layout',
        tone: 'success',
        message,
        action: { label: 'common.undo', run: () => layout.restore(done.before) },
      });
    }
    return true;
  }

  function moveTo(key, to, index, words = 'chart.moved') {
    if (!commit(moveMetric(layout.panels, key, to, unitOf, index))) return false;
    say(t(words, { name: nameOf(key), n: placeOf(key) }));
    return true;
  }
  function ownChart(key, index) {
    if (!commit(splitOff(layout.panels, key, index))) return false;
    say(t('chart.movedOwn', { name: nameOf(key), n: placeOf(key) }));
    return true;
  }
  function takeOff(key) {
    const p = layout.panels.findIndex((panel) => panel.metrics.includes(key));
    const at = layout.panels[p];
    const i = at.metrics.indexOf(key);
    const beside = at.metrics[i + 1] || at.metrics[i - 1];
    if (!commit(removeMetric(layout.panels, key))) return;
    say(t('chart.removed', { name: nameOf(key) }));
    // The focus to the chip beside it; with none left the chart has gone, so to the next
    // chart's "+ metric" (or "Add chart").
    const next = layout.panels[p] || layout.panels[p - 1];
    focusLater(
      beside
        ? chipButton(beside)
        : next
          ? `[data-layout-panel="${next.id}"] [data-add-metric]`
          : '[data-add-chart]'
    );
  }
  function addTo(id, key) {
    if (moveTo(key, id, undefined, 'chart.added')) focusLater(chipButton(key));
  }
  function split(id) {
    const at = layout.panels.find((panel) => panel.id === id);
    const first = at?.metrics[0];
    if (!commit(splitPanel(layout.panels, id))) return;
    say(t('chart.splitDone', { count: at.metrics.length }));
    focusLater(chipButton(first));
  }
  function removeChart(id) {
    const i = layout.panels.findIndex((panel) => panel.id === id);
    if (!commit(removePanel(layout.panels, id), { toast: 'chart.removedChart' })) return;
    const next = layout.panels[i] || layout.panels[i - 1];
    focusLater(next ? `[data-layout-panel="${next.id}"] [data-add-metric]` : '[data-add-chart]');
  }
  function shift(id, step) {
    const from = layout.panels.findIndex((panel) => panel.id === id);
    if (!commit(movePanel(layout.panels, id, from + step))) return;
    const to = layout.panels.findIndex((panel) => panel.id === id);
    say(t('chart.panelMoved', { n: to + 1, count: layout.panels.length }));
    // The grip (or the ⋯ menu) keeps the focus, in the chart's new place.
    focusLater(
      `[data-layout-panel="${id}"] ${compact.value ? '[data-chart-menu]' : '[data-grip]'}`
    );
  }
  // A chart as a table or as a plot (11.5). From the phone's ⋯ menu the menu closes: the
  // focus back on it, and the change said.
  function showTable(id, on) {
    layout.showTable(id, on);
    if (!compact.value) return;
    const n = layout.panels.findIndex((panel) => panel.id === id) + 1;
    say(t(on ? 'chart.tableOn' : 'chart.tableOff', { n }));
    focusLater(`[data-layout-panel="${id}"] [data-chart-menu]`);
  }

  // "Add chart": an empty chart at the bottom, its "+ metric" open.
  const panelRefs = {};
  function addChart() {
    if (!commit(addPanel(layout.panels))) return;
    const added = layout.panels[layout.panels.length - 1];
    say(t('chart.chartAdded', { n: layout.panels.length }));
    nextTick(() => panelRefs[added.id]?.openPicker());
  }

  // Dragging: what lies under the pointer.
  function targetAt(drag, x, y) {
    const el = document.elementFromPoint(x, y);
    if (drag.kind === 'panel') {
      const boxes = [...document.querySelectorAll('[data-layout-panel]')];
      let index = boxes.length;
      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i].getBoundingClientRect();
        if (y < box.top + box.height / 2) {
          index = i;
          break;
        }
      }
      return { kind: 'place', index };
    }
    if (el?.closest('[data-drop-own]')) return { kind: 'own' };
    const box = el?.closest('[data-layout-panel]');
    if (!box) return null;
    const id = box.dataset.layoutPanel;
    const panel = layout.panels.find((p) => p.id === id);
    if (!panel) return null;
    // Before the first chip right of the pointer in its row, or in a row below it; after the
    // last one from anywhere else in the box.
    const chips = [...box.querySelectorAll('[data-chip]')].filter(
      (chip) => chip.dataset.chip !== drag.key
    );
    let index = chips.length;
    for (let i = 0; i < chips.length; i++) {
      const r = chips[i].getBoundingClientRect();
      if (y < r.top || (y <= r.bottom && x < r.left + r.width / 2)) {
        index = i;
        break;
      }
    }
    return {
      kind: 'panel',
      id,
      index,
      before: chips[index]?.dataset.chip ?? null,
      last: chips[chips.length - 1]?.dataset.chip ?? null,
      refused: refusal(panel, drag.key, unitOf),
    };
  }
  function onDrop(item, target) {
    if (item.kind === 'panel') {
      const from = layout.panels.findIndex((panel) => panel.id === item.id);
      const to = target.index > from ? target.index - 1 : target.index;
      if (commit(movePanel(layout.panels, item.id, to))) {
        say(t('chart.panelMoved', { n: to + 1, count: layout.panels.length }));
      }
    } else if (target.kind === 'own') {
      ownChart(item.key, layout.panels.length);
    } else {
      moveTo(item.key, target.id, target.index);
    }
  }
  const drag = useLayoutDrag({ targetAt, onDrop });

  // What the dragged thing says beside the pointer: where it would go, or why not.
  const ghostNote = computed(() => {
    const target = drag.state.target;
    if (!target) return '';
    if (target.kind === 'own') return t('chart.ownChart');
    if (target.kind !== 'panel') return '';
    if (target.refused === 'full') return t('chart.full', { n: MAX_METRICS });
    if (target.refused === 'units') return t('chart.units');
    const n = layout.panels.findIndex((panel) => panel.id === target.id) + 1;
    return t('chart.moveTo', { n });
  });
  const overOwn = computed(() => drag.state.active && drag.state.target?.kind === 'own');
</script>

<template>
  <div class="w-full" :class="{ 'gq-dragging': drag.state.active }">
    <div class="mb-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
      <h2 id="telemetry-title" class="text-[15px] font-semibold text-fg sm:mr-2">
        {{ t('route.telemetry') }}
      </h2>
      <template v-if="state === 'ready' || state === 'loading'">
        <p v-if="!compact && ready" class="flex items-center gap-1.5 text-xs text-muted">
          <Move class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {{ t('chart.hint') }}
        </p>
        <div class="flex-1" />
        <LayoutMenu />
        <button
          type="button"
          class="flex h-8 items-center gap-1.5 rounded px-1.5 text-[13px] font-medium text-accent transition-colors hover:bg-accent/10 disabled:opacity-50 sm:px-2.5"
          :disabled="!ready"
          data-add-chart
          @click="addChart"
        >
          <Plus class="h-4 w-4" aria-hidden="true" />
          {{ t('chart.addChart') }}
        </button>
      </template>
    </div>

    <BaseAlert v-if="configFailed && ready" tone="info" class="mb-4" data-config-error>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span class="min-w-0 flex-1">
          {{ t('chart.configFailed') }}
        </span>
        <button
          type="button"
          class="font-medium text-accent hover:underline"
          @click="chartStore.fetchChartConfigurations()"
        >
          {{ t('common.tryAgain') }}
        </button>
      </div>
    </BaseAlert>

    <div v-if="state === 'loading'" class="flex flex-col gap-3" aria-busy="true">
      <ChartPlaceholder v-for="panel in panels" :key="panel.id" :panel="panel" :palette="palette" />
    </div>
    <BaseEmptyState
      v-else-if="state !== 'ready'"
      :icon="ChartLine"
      class="min-h-[240px]"
      :title="state === 'error' ? t('chart.notLoaded') : t('chart.empty')"
      :description="state === 'error' ? t('chart.notLoadedText') : t('chart.emptyText')"
      :data-chart-state="state"
    />

    <template v-else>
      <RangeBar :data="chartStore.summaryData" class="mb-3" />
      <div class="flex flex-col gap-3" :class="{ 'select-none': drag.state.active }">
        <LayoutPanel
          v-for="(panel, i) in panels"
          :key="panel.id"
          :ref="(el) => (el ? (panelRefs[panel.id] = el) : delete panelRefs[panel.id])"
          :panel="panel"
          :index="i"
          :count="panels.length"
          :panels="panels"
          :available="chartStore.available"
          :unit-of="unitOf"
          :palette="palette"
          :times="chartStore.times"
          :compact="compact"
          :table="layout.tables.has(panel.id)"
          :drag="drag"
          @table="(on) => showTable(panel.id, on)"
          @move="(key, to) => moveTo(key, to) && focusLater(chipButton(key))"
          @own="(key) => ownChart(key) && focusLater(chipButton(key))"
          @remove-metric="takeOff"
          @add="(key) => addTo(panel.id, key)"
          @split="split(panel.id)"
          @remove="removeChart(panel.id)"
          @shift="(step) => shift(panel.id, step)"
        />
        <BaseEmptyState
          v-if="!panels.length"
          :icon="ChartLine"
          class="min-h-[160px] rounded-[5px] border border-dashed border-line"
          :title="t('chart.noCharts')"
          :description="t('chart.noChartsText')"
          data-no-charts
        />
        <div
          v-else
          class="flex min-h-[44px] items-center justify-center gap-2 rounded-[5px] border border-dashed px-3 py-2 text-center text-[13px] transition-colors"
          :class="overOwn ? 'border-accent bg-accent/5 text-fg' : 'border-line-strong text-muted'"
          data-drop-own
          :data-drop-state="overOwn ? 'ok' : undefined"
        >
          <Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
          {{ coarse ? t('chart.ownTouch') : t('chart.own') }}
        </div>
      </div>
    </template>

    <p class="sr-only" aria-live="polite" data-layout-spoken>{{ spoken }}</p>

    <Teleport to="body">
      <div
        v-if="drag.state.active"
        class="pointer-events-none fixed left-0 top-0 z-[90] flex flex-col items-start gap-1"
        :style="{ transform: `translate(${drag.state.x + 12}px, ${drag.state.y + 14}px)` }"
        aria-hidden="true"
        data-drag-ghost
      >
        <span
          class="flex h-8 max-w-[260px] items-center truncate rounded-[3px] border border-accent bg-surface px-2.5 text-[13px] text-fg shadow-lg"
          >{{ drag.state.label }}</span
        >
        <span
          v-if="ghostNote"
          class="rounded-[3px] border px-1.5 py-0.5 text-[11px] shadow"
          :class="
            drag.state.target?.refused
              ? 'border-danger bg-surface text-danger'
              : 'border-accent bg-accent text-accent-fg'
          "
          >{{ ghostNote }}</span
        >
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
  /* While a metric or a chart is carried, the readings under the pointer would sit beneath it. */
  .gq-dragging :deep([data-cursor]) {
    display: none;
  }
</style>
