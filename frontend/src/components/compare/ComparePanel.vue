<script setup>
  // One metric of the routes compared, drawn over each other (12.3, R17): each route in its
  // colour and its dashes, lined up by distance or by time from the start (compareSeries.js).
  // The shared cursor: a line where it is, a dot on each route's reading there, and the
  // readings. Pointer, tap and keys move it (the plot is a slider over the x axis).
  import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { LoaderCircle, X } from '@lucide/vue';
  import { formatTick, formatValue } from '@/components/charts/chartTheme';
  import RouteBadge from './RouteBadge.vue';
  import { ROUTE_LINES } from './comparePaths';
  import { yTicks } from './compareSeries';

  const props = defineProps({
    // { key, name, unit }
    metric: { type: Object, required: true },
    // [{ letter, points: [{ x, y, t }], loading }], in letter order.
    lines: { type: Array, required: true },
    // The x axis: 0 to max (km or minutes).
    max: { type: Number, required: true },
    // The cursor's readings: [{ letter, reading: { x, y } | null }], or null.
    readings: { type: Array, default: null },
    cursorX: { type: Number, default: null },
    // "2.03 km" for the cursor's place, read out with the readings.
    xText: { type: String, default: '' },
    // How far one arrow key moves the cursor.
    step: { type: Number, required: true },
    // The plot's name: "Speed (OBD) by distance, routes A, B, C".
    label: { type: String, required: true },
  });
  const emit = defineEmits(['cursor', 'remove']);
  const { t } = useI18n();

  // The plot's room: GUTTER px for the y axis' numbers on the left, a little on the right.
  const GUTTER = 40;
  const RIGHT = 8;
  const TOP = 8;
  const BOTTOM = 6;
  const box = ref(null);
  const width = ref(0);
  const height = ref(0);
  let observer = null;
  onMounted(() => {
    observer = new ResizeObserver(() => {
      width.value = box.value?.clientWidth || 0;
      height.value = box.value?.clientHeight || 0;
    });
    observer.observe(box.value);
  });
  onBeforeUnmount(() => {
    observer?.disconnect();
    cancelAnimationFrame(frame);
  });

  const plotWidth = computed(() => Math.max(0, width.value - GUTTER - RIGHT));
  const plotHeight = computed(() => Math.max(0, height.value - TOP - BOTTOM));
  const ticks = computed(() => yTicks(props.lines.map((line) => line.points)));
  const xOf = (x) => GUTTER + (props.max > 0 ? (x / props.max) * plotWidth.value : 0);
  const yOf = (y) => {
    const lo = ticks.value[0];
    const hi = ticks.value[ticks.value.length - 1];
    return TOP + plotHeight.value - ((y - lo) / (hi - lo)) * plotHeight.value;
  };

  // Each route's line, A at the bottom; a break where its readings stop for a while.
  const paths = computed(() => {
    if (!plotWidth.value) return [];
    return props.lines.map((line) => {
      let d = '';
      let pen = false;
      for (const p of line.points) {
        if (p.x === null) {
          pen = false;
          continue;
        }
        d += `${pen ? 'L' : 'M'}${xOf(p.x).toFixed(1)} ${yOf(p.y).toFixed(1)}`;
        pen = true;
      }
      return {
        letter: line.letter,
        d,
        dash: ROUTE_LINES[line.letter].svg,
        width: line.letter === 'a' ? 2.25 : 1.75,
      };
    });
  });
  const hasReadings = computed(() => props.lines.some((line) => line.points.length));
  const loading = computed(() => props.lines.filter((line) => line.loading));

  const cursor = computed(() => {
    if (props.cursorX === null || !plotWidth.value || !props.readings) return null;
    return {
      x: xOf(props.cursorX),
      dots: props.readings
        .filter((r) => r.reading)
        .map((r) => ({ letter: r.letter, x: xOf(r.reading.x), y: yOf(r.reading.y) })),
      rows: props.readings.map((r) => ({
        letter: r.letter,
        value: r.reading ? r.reading.y : null,
      })),
    };
  });
  // The readings beside the line, on the side with room.
  const readout = ref(null);
  const readoutLeft = computed(() => {
    if (!cursor.value) return 0;
    const w = readout.value?.offsetWidth || 110;
    const right = cursor.value.x + 10;
    if (right + w <= width.value) return right;
    return Math.max(0, cursor.value.x - 10 - w);
  });

  // Pointer: the cursor follows it (once a frame); a tap puts it there.
  const source = computed(() => `panel-${props.metric.key}`);
  let frame = 0;
  let pointerX = null;
  function xAtPointer() {
    const rect = box.value.getBoundingClientRect();
    const f = (pointerX - rect.left - GUTTER) / plotWidth.value;
    if (!(plotWidth.value > 0) || f < 0 || f > 1) return null;
    return f * props.max;
  }
  function follow() {
    frame = 0;
    emit('cursor', pointerX === null ? null : xAtPointer(), source.value);
  }
  function onPointerMove(event) {
    if (event.pointerType === 'touch') return;
    pointerX = event.clientX;
    if (!frame) frame = requestAnimationFrame(follow);
  }
  function onPointerDown(event) {
    if (event.pointerType !== 'touch') return;
    pointerX = event.clientX;
    follow();
  }
  function onPointerLeave(event) {
    if (event.pointerType === 'touch') return;
    pointerX = null;
    cancelAnimationFrame(frame);
    frame = 0;
    emit('cursor', null, source.value);
  }

  // Keys: arrows a step, Page a tenth, Home and End the ends, Escape away.
  function onKeydown(event) {
    const now = props.cursorX;
    const moves = {
      ArrowRight: now === null ? 0 : now + props.step,
      ArrowUp: now === null ? 0 : now + props.step,
      ArrowLeft: now === null ? props.max : now - props.step,
      ArrowDown: now === null ? props.max : now - props.step,
      PageUp: (now ?? 0) + props.max / 10,
      PageDown: (now ?? 0) - props.max / 10,
      Home: 0,
      End: props.max,
    };
    if (event.key === 'Escape' && now !== null) {
      event.preventDefault();
      emit('cursor', null, null);
      return;
    }
    if (!(event.key in moves)) return;
    event.preventDefault();
    emit('cursor', Math.min(props.max, Math.max(0, moves[event.key])), `keys-${props.metric.key}`);
  }
  const onBlur = () => emit('cursor', null, `keys-${props.metric.key}`);

  const unitText = (value) =>
    value === null
      ? t('chart.noReading')
      : `${formatValue(value)}${props.metric.unit ? ' ' + props.metric.unit : ''}`;
  const valueText = computed(() => {
    if (!cursor.value) return t('chart.noMoment');
    const parts = cursor.value.rows.map(
      (row) => `${row.letter.toUpperCase()} ${unitText(row.value)}`
    );
    return `${props.xText}: ${parts.join(', ')}`;
  });
</script>

<template>
  <div class="rounded border border-line px-2 pb-1.5 pt-2" :data-compare-panel="metric.key">
    <div class="flex min-h-[28px] items-center gap-2.5 pl-10 text-[13px]">
      <h3 class="truncate font-semibold text-fg">{{ metric.name }}</h3>
      <span v-if="metric.unit" class="font-mono text-xs text-muted">{{ metric.unit }}</span>
      <span
        v-if="loading.length"
        class="flex items-center gap-1.5 text-xs text-subtle"
        role="status"
        data-panel-loading
      >
        <LoaderCircle class="h-3.5 w-3.5 animate-spin text-accent" aria-hidden="true" />
        {{
          t('compare.charts.loading', {
            routes: loading.map((l) => l.letter.toUpperCase()).join(', '),
          })
        }}
      </span>
      <button
        type="button"
        class="-mr-1 ml-auto flex h-7 w-7 flex-none items-center justify-center rounded text-muted hover:bg-raised hover:text-fg"
        :aria-label="t('compare.charts.remove', { name: metric.name })"
        :title="t('compare.charts.remove', { name: metric.name })"
        data-panel-remove
        @click="emit('remove')"
      >
        <X class="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
    <div
      ref="box"
      class="relative h-[120px] rounded-sm sm:h-[136px]"
      role="slider"
      tabindex="0"
      :aria-label="label"
      :aria-description="t('compare.charts.keys')"
      :aria-valuemin="0"
      :aria-valuemax="max"
      :aria-valuenow="cursorX ?? 0"
      :aria-valuetext="valueText"
      aria-orientation="horizontal"
      @pointermove="onPointerMove"
      @pointerdown="onPointerDown"
      @pointerleave="onPointerLeave"
      @keydown="onKeydown"
      @blur="onBlur"
    >
      <svg v-if="width" class="absolute inset-0" :width="width" :height="height" aria-hidden="true">
        <g class="font-mono" font-size="11">
          <template v-for="tick in ticks" :key="tick">
            <line
              :x1="GUTTER"
              :x2="width - RIGHT"
              :y1="yOf(tick)"
              :y2="yOf(tick)"
              stroke="rgb(var(--color-line))"
              stroke-width="1"
            />
            <text
              :x="GUTTER - 6"
              :y="yOf(tick)"
              text-anchor="end"
              dominant-baseline="middle"
              fill="rgb(var(--color-subtle))"
            >
              {{ formatTick(tick) }}
            </text>
          </template>
        </g>
        <path
          v-for="path in paths"
          :key="path.letter"
          :d="path.d"
          fill="none"
          :stroke="`rgb(var(--color-route-${path.letter}))`"
          :stroke-width="path.width"
          :stroke-dasharray="path.dash || undefined"
          stroke-linecap="round"
          stroke-linejoin="round"
          :data-line="path.letter"
        />
        <template v-if="cursor">
          <line
            :x1="cursor.x"
            :x2="cursor.x"
            :y1="TOP"
            :y2="height - BOTTOM"
            stroke="rgb(var(--color-subtle))"
            stroke-width="1"
            stroke-dasharray="3 3"
          />
          <circle
            v-for="dot in cursor.dots"
            :key="dot.letter"
            :cx="dot.x"
            :cy="dot.y"
            r="4"
            :fill="`rgb(var(--color-route-${dot.letter}))`"
            stroke="rgb(var(--color-surface))"
            stroke-width="2"
            :data-dot="dot.letter"
          />
        </template>
      </svg>
      <p
        v-if="!hasReadings && !loading.length"
        class="pointer-events-none absolute inset-0 flex items-center justify-center pl-10 text-sm text-subtle"
        data-panel-empty
      >
        {{ t('compare.charts.none', { name: metric.name }) }}
      </p>
      <div
        v-if="cursor"
        ref="readout"
        class="pointer-events-none absolute top-1 z-[1] flex flex-col gap-0.5 rounded border border-line-strong bg-surface/95 px-2 py-1.5 shadow-sm"
        :style="{ left: `${readoutLeft}px` }"
        aria-hidden="true"
        data-readout
      >
        <span
          v-for="row in cursor.rows"
          :key="row.letter"
          class="flex items-center gap-1.5 whitespace-nowrap font-mono text-xs"
          :data-reading="row.letter"
        >
          <RouteBadge :letter="row.letter" small />
          <span v-if="row.value === null" class="text-faint">–</span>
          <span v-else class="font-semibold text-fg"
            >{{ formatValue(row.value)
            }}<span v-if="metric.unit" class="ml-1 font-normal text-subtle">{{
              metric.unit
            }}</span></span
          >
        </span>
      </div>
    </div>
  </div>
</template>
