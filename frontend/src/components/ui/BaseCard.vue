<script setup>
  defineProps({
    title: { type: String, default: '' },
    // Set to false when the content brings its own padding (lists, maps, charts).
    padded: { type: Boolean, default: true },
  });
</script>

<template>
  <section class="rounded-lg border border-line bg-surface shadow-sm">
    <header
      v-if="title || $slots.header || $slots.actions"
      class="flex items-center justify-between gap-3 border-b border-line px-4 py-3"
    >
      <slot name="header">
        <h2 class="text-sm font-semibold text-fg">{{ title }}</h2>
      </slot>
      <div v-if="$slots.actions" class="flex items-center gap-2">
        <slot name="actions" />
      </div>
    </header>
    <div :class="padded && 'p-4'">
      <slot />
    </div>
    <footer v-if="$slots.footer" class="border-t border-line px-4 py-3">
      <slot name="footer" />
    </footer>
  </section>
</template>
