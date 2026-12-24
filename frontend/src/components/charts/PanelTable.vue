<script setup>
  // One chart's readings as a table (11.5), in place of its plot: a row for each moment one
  // of its metrics has a reading, the time and each metric's value. It shows the picked
  // stretch, as the plot would. The shared cursor's moment is marked, and kept in view when it
  // moves on the map, another chart or in the replay; pointing at a row moves it there.
  // Only the rows in view (and a few around them) are drawn: a route has thousands.
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { numberFormat } from '@/i18n/locale';
  import { useCursorStore } from '@/stores/cursorStore';
  import { useRangeStore } from '@/stores/rangeStore';
  import { formatClock, formatValue, readingsByTime, seriesColor } from './chartTheme';
  import { nearestTime } from './chartSeries';

  const props = defineProps({
    // { id, series: [{ key, name, unit, data }] }: a panel of the chart store's panelSeries
    chart: { type: Object, required: true },
    // Its metrics' names, for the table's name.
    label: { type: String, required: true },
    // readChartPalette() of the current theme: the colour keys, as on the chips.
    palette: { type: Object, required: true },
  });

  const { t } = useI18n();
  const cursor = useCursorStore();
  const rangeStore = useRangeStore();
  const source = computed(() => `table-${props.chart.id}`);
  const whole = numberFormat({ maximumFractionDigits: 0 });

  // A row is this high (the CSS too): what is drawn is worked out from the scroll position.
  const ROW = 28;
  const AROUND = 8;

  // The metrics with readings on this route, in the chart's order, with their colours.
  const columns = computed(() =>
    props.chart.series
      .map((metric, i) => ({ ...metric, color: seriesColor(props.palette, i) }))
      .filter((metric) => metric.data.some((p) => p.y !== null))
  );
  const readings = computed(() => readingsByTime(columns.value));
  const allTimes = computed(() => {
    const times = new Set();
    for (const byTime of readings.value) for (const at of byTime.keys()) times.add(at);
    return [...times].sort((a, b) => a - b);
  });
  // The first index at or after t.
  function lowerBound(list, t) {
    let lo = 0;
    let hi = list.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid] < t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  const rows = computed(() => {
    const range = rangeStore.range;
    const all = allTimes.value;
    if (!range) return all;
    return all.slice(lowerBound(all, range.from), lowerBound(all, range.to + 1));
  });

  const count = computed(() => {
    const shown = rows.value.length;
    if (!rangeStore.range) return t('chart.tableCount', { count: whole.format(shown) }, shown);
    return t('chart.tableCountRange', {
      count: whole.format(shown),
      total: whole.format(allTimes.value.length),
    });
  });

  // What is in view.
  const box = ref(null);
  const head = ref(null);
  const scrollTop = ref(0);
  const viewHeight = ref(320);
  const headHeight = ref(ROW);
  const first = computed(() =>
    Math.max(0, Math.floor((scrollTop.value - headHeight.value) / ROW) - AROUND)
  );
  const last = computed(() =>
    Math.min(
      rows.value.length,
      Math.ceil((scrollTop.value - headHeight.value + viewHeight.value) / ROW) + AROUND
    )
  );
  const shown = computed(() =>
    rows.value.slice(first.value, last.value).map((at, i) => ({ at, index: first.value + i }))
  );
  const above = computed(() => first.value * ROW);
  const below = computed(() => Math.max(0, rows.value.length - last.value) * ROW);

  function measure() {
    if (!box.value) return;
    viewHeight.value = box.value.clientHeight;
    headHeight.value = head.value?.offsetHeight || ROW;
    scrollTop.value = box.value.scrollTop;
  }

  // The cursor's moment: the row nearest to it. A replay's moment between two readings marks
  // the nearer one; one well past the rows (outside the picked stretch) marks none.
  const SLACK_MS = 5000;
  const current = computed(() => {
    const list = rows.value;
    const at = cursor.time;
    if (at === null || !list.length) return null;
    if (at < list[0] - SLACK_MS || at > list[list.length - 1] + SLACK_MS) return null;
    return nearestTime(list, at);
  });

  // Kept in view when it moves elsewhere: on the map, on a chart, in the replay. Only the
  // table scrolls, never the page.
  function keepInView(at) {
    const el = box.value;
    if (!el || at === null) return;
    const top = headHeight.value + lowerBound(rows.value, at) * ROW;
    const view = el.clientHeight - headHeight.value;
    if (top - headHeight.value < el.scrollTop) el.scrollTop = top - headHeight.value;
    else if (top + ROW > el.scrollTop + headHeight.value + view) {
      el.scrollTop = top + ROW - headHeight.value - view;
    }
  }
  watch(
    current,
    (at) => {
      if (cursor.source !== source.value) keepInView(at);
    },
    { flush: 'post' }
  );
  // Another stretch: from its top, or where the cursor is.
  watch(
    () => rangeStore.range,
    () =>
      nextTick(() => {
        if (box.value) box.value.scrollTop = 0;
        measure();
        keepInView(current.value);
      })
  );

  // Pointing at a row moves the cursor there (a tap: until the next tap). Rows scrolled under
  // a pointer that stays put count too.
  let pointer = null;
  function pointAt(x, y) {
    const row = document.elementFromPoint(x, y)?.closest?.('tr[data-row]');
    if (row && box.value?.contains(row)) cursor.show(Number(row.dataset.row), source.value);
    else cursor.hide(source.value);
  }
  function onPointerMove(event) {
    if (event.pointerType === 'touch') return;
    pointer = { x: event.clientX, y: event.clientY };
    pointAt(pointer.x, pointer.y);
  }
  function onPointerUp(event) {
    if (event.pointerType === 'touch') pointAt(event.clientX, event.clientY);
  }
  function onPointerLeave(event) {
    if (event.pointerType === 'touch') return;
    pointer = null;
    cursor.hide(source.value);
  }
  let frame = 0;
  function onScroll() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      scrollTop.value = box.value?.scrollTop ?? 0;
      if (pointer) pointAt(pointer.x, pointer.y);
    });
  }

  let resizeObserver = null;
  onMounted(() => {
    measure();
    keepInView(current.value);
    resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(box.value);
    if (head.value) resizeObserver.observe(head.value);
  });
  onBeforeUnmount(() => {
    resizeObserver?.disconnect();
    cancelAnimationFrame(frame);
    cursor.hide(source.value);
  });

  const valueOf = (column, at) => readings.value[columns.value.indexOf(column)].get(at) ?? null;
  const tableLabel = computed(() => t('chart.tableLabel', { names: props.label }));
</script>

<template>
  <div class="gq-table" :data-table="chart.id">
    <p
      v-if="!columns.length"
      class="flex h-[200px] items-center justify-center text-sm text-subtle sm:h-[240px]"
      data-chart-empty
    >
      {{ t('chart.noneHasReading') }}
    </p>
    <template v-else>
      <div
        ref="box"
        class="max-h-[280px] overflow-auto rounded-sm sm:max-h-[320px]"
        role="region"
        tabindex="0"
        :aria-label="tableLabel"
        data-table-box
        @scroll="onScroll"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointerleave="onPointerLeave"
      >
        <table
          class="w-full border-separate border-spacing-0 text-[13px]"
          :aria-rowcount="rows.length + 1"
        >
          <caption class="sr-only">
            {{
              tableLabel
            }}:
            {{
              count
            }}
          </caption>
          <thead ref="head">
            <tr aria-rowindex="1">
              <th
                scope="col"
                class="sticky top-0 z-[1] w-px whitespace-nowrap border-b border-line bg-surface px-3 py-1.5 text-left align-bottom text-xs font-medium text-muted"
              >
                {{ t('chart.time') }}
              </th>
              <th
                v-for="column in columns"
                :key="column.key"
                scope="col"
                class="sticky top-0 z-[1] border-b border-line bg-surface px-3 py-1.5 text-right align-bottom text-xs font-medium text-muted"
                :data-column="column.key"
              >
                <!-- The width the room left over would squeeze it under (the cell's own does not hold). -->
                <span class="block text-fg-secondary sm:min-w-[7rem]">{{ column.name }}</span>
                <span class="mt-0.5 flex items-center justify-end gap-1.5 font-mono font-normal">
                  <span
                    class="h-0.5 w-3 shrink-0 rounded-[1px]"
                    :style="{ background: column.color }"
                    aria-hidden="true"
                  />
                  <span v-if="column.unit" class="text-subtle">{{ column.unit }}</span>
                </span>
              </th>
              <!-- The room left over: the values stay beside their times. -->
              <th
                class="sticky top-0 z-[1] w-full border-b border-line bg-surface p-0"
                aria-hidden="true"
              />
            </tr>
          </thead>
          <tbody>
            <tr v-if="above" aria-hidden="true">
              <td :colspan="columns.length + 2" class="p-0" :style="{ height: `${above}px` }" />
            </tr>
            <tr
              v-for="row in shown"
              :key="row.at"
              :aria-rowindex="row.index + 2"
              :aria-current="row.at === current ? 'true' : undefined"
              class="gq-table-row"
              :class="row.at === current ? 'bg-accent/10' : 'hover:bg-raised'"
              :data-row="row.at"
            >
              <th
                scope="row"
                class="whitespace-nowrap px-3 text-left font-mono font-normal text-fg-secondary"
              >
                {{ formatClock(row.at) }}
              </th>
              <td
                v-for="column in columns"
                :key="column.key"
                class="whitespace-nowrap px-3 text-right font-mono tabular-nums text-fg"
              >
                <template v-if="valueOf(column, row.at) !== null">{{
                  formatValue(valueOf(column, row.at))
                }}</template>
                <template v-else>
                  <span class="text-faint" aria-hidden="true">–</span>
                  <span class="sr-only">{{ t('chart.noReading') }}</span>
                </template>
              </td>
              <td class="p-0" aria-hidden="true" />
            </tr>
            <tr v-if="below" aria-hidden="true">
              <td :colspan="columns.length + 2" class="p-0" :style="{ height: `${below}px` }" />
            </tr>
          </tbody>
        </table>
        <p
          v-if="!rows.length"
          class="flex h-[120px] items-center justify-center text-sm text-subtle"
          data-table-none
        >
          {{ t('chart.tableNone') }}
        </p>
      </div>
      <p class="mt-1.5 px-1 text-xs text-muted" aria-hidden="true" data-table-count>
        {{ count }}
      </p>
    </template>
  </div>
</template>

<style>
  /* The height the rows are counted by (PanelTable's ROW). */
  .gq-table-row > th,
  .gq-table-row > td {
    height: 28px;
    padding-top: 0;
    padding-bottom: 0;
    line-height: 28px;
  }
</style>
