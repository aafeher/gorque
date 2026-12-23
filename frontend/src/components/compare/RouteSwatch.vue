<script setup>
  // A route's line, small: its colour and its dashes (comparePaths.js ROUTE_LINES), for the
  // legends of the map and the charts.
  import { ROUTE_LINES } from './comparePaths';

  defineProps({ letter: { type: String, required: true } });
</script>

<template>
  <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true" class="flex-none">
    <line
      x1="2"
      y1="4"
      x2="20"
      y2="4"
      :stroke="`rgb(var(--color-route-${letter}))`"
      :stroke-width="ROUTE_LINES[letter].svg ? 2.5 : 4"
      :stroke-dasharray="ROUTE_LINES[letter].svg || undefined"
      stroke-linecap="round"
    />
  </svg>
</template>
