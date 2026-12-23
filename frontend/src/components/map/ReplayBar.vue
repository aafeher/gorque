<script setup>
  // The replay bar under the map (R10): play the route at 1×, 8× or 32×, the moment it is
  // at, a scrubber over the whole route and "Follow car". The map's marker and every chart's
  // cursor show the replay's moment; a moment pointed at shows instead, for as long as it is
  // pointed at. With a stretch picked on a chart (6.3) the replay plays that stretch.
  // Narrow (a phone): two rows, the scrubber on its own between the route's start and end.
  import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { LocateFixed, Pause, Play } from '@lucide/vue';
  import BaseSegmented from '@/components/ui/BaseSegmented.vue';
  import { SPEEDS, useReplayStore } from '@/stores/replayStore';
  import { useCursorStore } from '@/stores/cursorStore';
  import { useRangeStore } from '@/stores/rangeStore';
  import { dateFormat } from '@/i18n/locale';
  import { advance, playFrom, stepTo } from './replay';

  const props = defineProps({
    // The times of the route's readings, oldest first (epoch ms).
    times: { type: Array, default: () => [] },
    // While the route loads, or when it could not be loaded.
    disabled: { type: Boolean, default: false },
    // The route is drawn, its speeds are still on their way (R14): the bar is shown faded,
    // out of reach until they are in.
    waiting: { type: Boolean, default: false },
  });

  const { t } = useI18n();
  const replay = useReplayStore();
  const cursor = useCursorStore();
  const rangeStore = useRangeStore();

  const start = computed(() => props.times[0] ?? null);
  const end = computed(() => props.times[props.times.length - 1] ?? null);
  const ready = computed(
    () => !props.disabled && props.times.length > 1 && end.value > start.value
  );
  // Before the first Play the knob waits at the start, with no marker on the map.
  const at = computed(() => replay.time ?? start.value);
  const percent = (time) =>
    ready.value
      ? Math.min(100, Math.max(0, ((time - start.value) / (end.value - start.value)) * 100))
      : 0;
  const played = computed(() => percent(at.value));

  // What it plays: the picked stretch, else the whole route.
  function bounds() {
    const range = rangeStore.range;
    const from = start.value;
    const to = end.value;
    return range ? { from: Math.max(range.from, from), to: Math.min(range.to, to) } : { from, to };
  }
  const stretch = computed(() => {
    if (!rangeStore.range || !ready.value) return null;
    const { from, to } = bounds();
    return { left: percent(from), width: Math.max(percent(to) - percent(from), 0.5) };
  });

  const clockSeconds = dateFormat({
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const clock = dateFormat({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const now = computed(() => (at.value === null ? '--:--:--' : clockSeconds.format(at.value)));
  const startText = computed(() => (start.value === null ? '--:--' : clock.format(start.value)));
  const endText = computed(() => (end.value === null ? '--:--' : clock.format(end.value)));

  const followTint = computed(() => (replay.follow ? 'text-accent' : 'text-muted'));
  const speedOptions = SPEEDS.map((speed) => ({ value: String(speed), label: `${speed}×` }));

  // The clock: a frame at a time, the route's time running speed times as fast, by the real
  // time gone (a slow device still plays at its speed). A hidden tab draws no frames: back on
  // it, the replay goes on from where it was, and a frame counts as a second at most.
  let frame = 0;
  let last = 0;
  // While the knob is dragged the replay holds where it is put.
  let holding = false;
  function play() {
    if (!ready.value) return;
    const { from, to } = bounds();
    // A moment tapped on a chart would hide the replay's.
    cursor.hide();
    replay.seek(playFrom(replay.time, from, to));
    replay.playing = true;
    last = performance.now();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }
  function pause() {
    replay.playing = false;
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function tick(time) {
    frame = 0;
    if (!replay.playing) return;
    const ms = Math.min(Math.max(time - last, 0), 1000);
    last = time;
    if (!holding) {
      const { from, to } = bounds();
      const next = advance(props.times, replay.time, ms * replay.speed, from, to);
      replay.seek(next.t);
      if (next.ended) return pause();
    }
    frame = requestAnimationFrame(tick);
  }
  const toggle = () => (replay.playing ? pause() : play());
  function onVisibility() {
    if (document.visibilityState === 'visible') last = performance.now();
  }
  // Stopped from elsewhere (another route), or the route is no longer there.
  watch(
    () => replay.playing,
    (on) => !on && pause()
  );
  watch(ready, (on) => !on && pause());

  // The scrubber: a drag or a tap anywhere on it, or its keys.
  const scrubber = ref(null);
  function seekAtPointer(event) {
    const box = scrubber.value.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    cursor.hide();
    replay.seek(start.value + share * (end.value - start.value));
  }
  function onScrubDown(event) {
    if (!ready.value || event.button !== 0) return;
    scrubber.value.setPointerCapture?.(event.pointerId);
    holding = true;
    seekAtPointer(event);
  }
  function onScrubMove(event) {
    if (holding) seekAtPointer(event);
  }
  function onScrubUp() {
    holding = false;
    last = performance.now();
  }
  function onScrubKey(event) {
    if (!ready.value) return;
    if (event.key === ' ') {
      event.preventDefault();
      toggle();
      return;
    }
    const to = stepTo(event.key, at.value, start.value, end.value);
    if (to === null) return;
    event.preventDefault();
    cursor.hide();
    replay.seek(to);
  }

  // Two rows when the bar is narrow, by its own width (the page's columns vary).
  const root = ref(null);
  const compact = ref(true);
  let observer = null;
  const NARROW = 680;
  let firstFrame = 0;
  onMounted(() => {
    // Measured before the first frame too (the observer's first word can come a few frames
    // after the bar is on screen, and the switch to one row would move the page below), and
    // in it, before the browser lays the page out: not at once, while the page is still being
    // built, which would make it lay the page out midway.
    firstFrame = requestAnimationFrame(() => {
      const style = getComputedStyle(root.value);
      const inner =
        root.value.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      compact.value = inner < NARROW;
    });
    observer = new ResizeObserver(([entry]) => {
      compact.value = entry.contentRect.width < NARROW;
    });
    observer.observe(root.value);
    document.addEventListener('visibilitychange', onVisibility);
  });
  onBeforeUnmount(() => {
    cancelAnimationFrame(firstFrame);
    observer?.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    pause();
  });
</script>

<template>
  <div
    ref="root"
    role="group"
    :aria-label="t('replay.bar')"
    data-replay
    :data-compact="compact || undefined"
    :data-replay-waiting="waiting || undefined"
    :inert="waiting || undefined"
    class="flex flex-wrap items-center border-t border-line bg-surface px-3 transition-opacity"
    :class="[compact ? 'gap-x-2.5 gap-y-1.5 py-2.5' : 'gap-3 py-2', { 'opacity-[.45]': waiting }]"
  >
    <button
      type="button"
      data-replay-play
      :aria-label="replay.playing ? t('replay.pause') : t('replay.play')"
      :disabled="!ready"
      class="flex h-10 w-11 flex-none items-center justify-center rounded bg-accent text-accent-fg transition-colors hover:bg-accent-hover disabled:cursor-default disabled:opacity-40 disabled:hover:bg-accent"
      :class="compact ? '' : 'order-1'"
      @click="toggle"
    >
      <Pause
        v-if="replay.playing"
        class="h-[18px] w-[18px]"
        fill="currentColor"
        aria-hidden="true"
      />
      <Play v-else class="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true" />
    </button>

    <span
      class="whitespace-nowrap font-mono tabular-nums"
      :class="compact ? 'text-[15px] font-semibold text-fg' : 'order-3 text-[13px]'"
      data-replay-time
    >
      <template v-if="compact">{{ now }}</template>
      <template v-else>
        <span class="font-semibold text-fg">{{ now }}</span>
        <span class="text-subtle"> · {{ startText }} – {{ endText }}</span>
      </template>
    </span>
    <span v-if="compact" class="flex-1" aria-hidden="true"></span>

    <BaseSegmented
      :label="t('replay.speed')"
      :options="speedOptions"
      :model-value="String(replay.speed)"
      small
      :class="compact ? '' : 'order-2'"
      data-replay-speed
      @update:model-value="replay.setSpeed(Number($event))"
    />
    <!-- Narrow, Follow car is above the scrubber: before it for Tab as well. -->
    <button
      v-if="compact"
      type="button"
      data-replay-follow
      :aria-pressed="replay.follow"
      :aria-label="t('replay.follow')"
      class="flex h-10 w-10 flex-none items-center justify-center rounded border border-line-strong bg-raised transition-colors hover:bg-raised-hover"
      @click="replay.setFollow(!replay.follow)"
    >
      <LocateFixed class="h-4 w-4" :class="followTint" aria-hidden="true" />
    </button>

    <div
      class="flex items-center gap-2"
      :class="compact ? 'basis-full' : 'order-4 min-w-[200px] flex-1'"
    >
      <span v-if="compact" class="font-mono text-[11px] text-subtle" aria-hidden="true">
        {{ startText }}
      </span>
      <div
        ref="scrubber"
        role="slider"
        :tabindex="ready ? 0 : -1"
        :aria-label="t('replay.position')"
        :aria-valuemin="start ?? 0"
        :aria-valuemax="end ?? 0"
        :aria-valuenow="at === null ? 0 : Math.round(at)"
        :aria-valuetext="now"
        :aria-disabled="!ready || undefined"
        aria-describedby="replay-keys"
        data-replay-position
        class="relative h-7 flex-1 touch-pan-y"
        :class="ready ? 'cursor-pointer' : 'opacity-50'"
        @pointerdown="onScrubDown"
        @pointermove="onScrubMove"
        @pointerup="onScrubUp"
        @pointercancel="onScrubUp"
        @keydown="onScrubKey"
      >
        <span class="absolute inset-x-0 top-3 h-1 rounded-full bg-line"></span>
        <span
          v-if="stretch"
          class="absolute top-3 h-1 rounded-full bg-accent/35"
          :style="{ left: `${stretch.left}%`, width: `${stretch.width}%` }"
          data-replay-stretch
        ></span>
        <span
          class="absolute left-0 top-3 h-1 rounded-full bg-accent"
          :style="{ width: `${played}%` }"
        ></span>
        <span
          class="absolute rounded-full border-[3px] border-accent bg-surface dark:bg-fg"
          :class="compact ? 'top-[5px] h-[18px] w-[18px]' : 'top-[7px] h-3.5 w-3.5'"
          :style="{ left: `calc(${played}% - ${compact ? 9 : 7}px)` }"
          data-replay-knob
        ></span>
      </div>
      <span v-if="compact" class="font-mono text-[11px] text-subtle" aria-hidden="true">
        {{ endText }}
      </span>
      <span id="replay-keys" class="sr-only">{{ t('replay.keys') }}</span>
    </div>

    <button
      v-if="!compact"
      type="button"
      data-replay-follow
      :aria-pressed="replay.follow"
      class="order-5 flex h-8 flex-none items-center gap-1.5 rounded border border-line-strong bg-raised px-2.5 text-[13px] text-fg transition-colors hover:bg-raised-hover"
      @click="replay.setFollow(!replay.follow)"
    >
      <LocateFixed class="h-4 w-4" :class="followTint" aria-hidden="true" />
      {{ t('replay.follow') }}
    </button>
  </div>
</template>
