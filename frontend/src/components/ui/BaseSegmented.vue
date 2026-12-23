<script setup>
  // A segmented control (R15): a few choices side by side, the one in effect pressed. Drawn
  // as the language switch is.
  defineProps({
    // The group's name, for screen readers.
    label: { type: String, required: true },
    // [{ value, label }]
    options: { type: Array, required: true },
    modelValue: { type: String, required: true },
    // Smaller buttons in monospace (the replay's 1×, 8×, 32×).
    small: { type: Boolean, default: false },
  });
  const emit = defineEmits(['update:modelValue']);
</script>

<template>
  <div
    role="group"
    :aria-label="label"
    class="inline-flex gap-0.5 rounded border border-line-strong bg-rail p-[3px]"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :aria-pressed="modelValue === option.value"
      :data-value="option.value"
      class="rounded-[3px] transition-colors"
      :class="[
        small ? 'h-[30px] px-2 font-mono text-xs sm:h-8 sm:px-2.5' : 'h-[34px] px-3.5 text-[13px]',
        modelValue === option.value
          ? 'bg-line font-semibold text-fg'
          : 'font-medium text-fg-secondary hover:bg-raised hover:text-fg',
      ]"
      @click="modelValue !== option.value && emit('update:modelValue', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
