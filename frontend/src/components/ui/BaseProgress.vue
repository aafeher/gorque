<script setup>
  // A thin bar for work under way whose end can't be told (a download without a size): a
  // stretch of accent runs along it. With reduced motion it stands still, half lit. The
  // outer element takes the caller's classes (fixed along the top, a width…).
  defineProps({
    // What is loading, for screen readers.
    label: { type: String, required: true },
  });
</script>

<template>
  <div role="progressbar" :aria-label="label">
    <div class="gq-progress" />
  </div>
</template>

<style scoped>
  .gq-progress {
    position: relative;
    height: 2px;
    overflow: hidden;
    background: rgb(var(--color-accent) / 0.15);
  }
  .gq-progress::after {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 40%;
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
    .gq-progress::after {
      width: 100%;
      opacity: 0.5;
      animation: none;
    }
  }
</style>
