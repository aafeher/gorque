<script setup>
  // A checkbox with its label; the whole row is clickable.
  defineOptions({ inheritAttrs: false });
  const model = defineModel({ type: Boolean, default: false });
</script>

<template>
  <label
    class="flex min-h-[32px] cursor-pointer items-center gap-2.5 text-[13px] text-fg-secondary"
  >
    <input
      v-bind="$attrs"
      v-model="model"
      type="checkbox"
      class="h-4 w-4 shrink-0 cursor-pointer rounded-sm accent-accent"
    />
    <slot />
  </label>
</template>
