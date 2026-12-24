<script setup>
  defineProps({
    tone: {
      type: String,
      default: 'neutral',
      validator: (v) => ['neutral', 'accent', 'success', 'warning', 'danger'].includes(v),
    },
    // Values, times and ids are set in the mono face.
    mono: { type: Boolean, default: false },
  });

  const tones = {
    neutral: 'bg-raised border-line text-fg-secondary',
    accent: 'bg-accent/10 border-accent/30 text-accent',
    success: 'bg-success/10 border-success/30 text-success',
    warning: 'bg-warning/10 border-warning/30 text-warning',
    danger: 'bg-danger/10 border-danger/30 text-danger',
  };
</script>

<template>
  <span
    class="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium"
    :class="[tones[tone], mono && 'font-mono']"
  >
    <slot />
  </span>
</template>
