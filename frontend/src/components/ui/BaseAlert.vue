<script setup>
  // A message box for a whole form or page: danger for errors, success for confirmations.
  // Danger is announced at once (role alert); success politely (role status).
  import { computed } from 'vue';
  import { CircleAlert, CircleCheck, Info } from '@lucide/vue';

  const props = defineProps({
    tone: {
      type: String,
      default: 'info',
      validator: (v) => ['info', 'success', 'danger'].includes(v),
    },
  });

  const tones = {
    info: {
      icon: Info,
      classes: 'border-line bg-raised text-fg-secondary',
      iconClass: 'text-subtle',
    },
    success: {
      icon: CircleCheck,
      classes: 'border-success/30 bg-success/10 text-fg',
      iconClass: 'text-success',
    },
    danger: {
      icon: CircleAlert,
      classes: 'border-danger/30 bg-danger/10 text-fg',
      iconClass: 'text-danger',
    },
  };
  const current = computed(() => tones[props.tone]);
</script>

<template>
  <div
    :role="tone === 'danger' ? 'alert' : 'status'"
    class="flex items-start gap-2 rounded border px-3 py-2.5 text-sm"
    :class="current.classes"
  >
    <component
      :is="current.icon"
      class="mt-px h-4 w-4 shrink-0"
      :class="current.iconClass"
      aria-hidden="true"
    />
    <div class="min-w-0 flex-1"><slot /></div>
  </div>
</template>
