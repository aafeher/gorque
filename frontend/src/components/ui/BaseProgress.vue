<script setup>
  // A thin bar for work under way. With a value (0–1) it is lit that far; without one (a
  // download without a size) a stretch of accent runs along it, which stands still, half
  // lit, with reduced motion. The outer element takes the caller's classes (fixed along the
  // top, a width…).
  import { computed } from 'vue';

  const props = defineProps({
    // What is loading, for screen readers.
    label: { type: String, required: true },
    value: { type: Number, default: null },
    // How far, in words ("1,265 of 2,040 points"), for screen readers; else the percentage.
    valueText: { type: String, default: null },
    // sm: 2 px, along the top of the page; md: 4 px, in a note; lg: 3 px, in a chart.
    size: { type: String, default: 'sm' },
  });
  const known = computed(() => props.value !== null && Number.isFinite(props.value));
  const percent = computed(() => Math.round(Math.max(0, Math.min(1, props.value)) * 100));
</script>

<template>
  <div
    role="progressbar"
    :aria-label="label"
    :aria-valuemin="known ? 0 : undefined"
    :aria-valuemax="known ? 100 : undefined"
    :aria-valuenow="known ? percent : undefined"
    :aria-valuetext="known && valueText ? valueText : undefined"
  >
    <div class="gq-progress" :class="[`gq-progress-${size}`, { 'gq-progress-known': known }]">
      <div v-if="known" class="gq-progress-bar" :style="{ width: `${percent}%` }" />
    </div>
  </div>
</template>

<style scoped>
  .gq-progress {
    position: relative;
    height: 2px;
    overflow: hidden;
    background: rgb(var(--color-accent) / 0.15);
  }
  .gq-progress-md {
    height: 4px;
    border-radius: 2px;
    background: rgb(var(--color-line));
  }
  .gq-progress-lg {
    height: 3px;
    border-radius: 2px;
    background: rgb(var(--color-line));
  }
  .gq-progress-bar {
    height: 100%;
    border-radius: inherit;
    background: rgb(var(--color-accent));
    transition: width 0.3s ease-out;
  }
  .gq-progress:not(.gq-progress-known)::after {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 40%;
    border-radius: inherit;
    background: rgb(var(--color-accent));
    animation: gq-progress 1.3s ease-in-out infinite;
  }
  @keyframes gq-progress {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(250%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .gq-progress-bar {
      transition: none;
    }
    .gq-progress:not(.gq-progress-known)::after {
      width: 100%;
      opacity: 0.5;
      animation: none;
    }
  }
</style>
