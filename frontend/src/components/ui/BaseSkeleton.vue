<script setup>
  // A placeholder block shown while content loads. Size it with classes, e.g. class="h-4 w-32".
  defineProps({
    round: { type: Boolean, default: false },
  });
</script>

<template>
  <div
    class="bg-line-strong motion-safe:animate-pulse"
    :class="round ? 'rounded-full' : 'rounded'"
    aria-hidden="true"
  />
</template>
