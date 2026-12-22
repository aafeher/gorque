<script setup>
  defineProps({
    icon: { type: [Object, Function], default: null },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    tone: { type: String, default: 'neutral', validator: (v) => ['neutral', 'danger'].includes(v) },
    // The element of the title: a heading (h1, h2…) when it heads the page or a section.
    titleTag: { type: String, default: 'p' },
  });
</script>

<template>
  <div class="flex flex-col items-center justify-center gap-3 px-4 py-8 text-center">
    <div
      v-if="icon"
      class="flex h-10 w-10 items-center justify-center rounded-full"
      :class="tone === 'danger' ? 'bg-danger/10 text-danger' : 'bg-raised text-subtle'"
    >
      <component :is="icon" class="h-5 w-5" aria-hidden="true" />
    </div>
    <div class="space-y-1">
      <component
        :is="titleTag"
        class="text-sm font-medium"
        :class="tone === 'danger' ? 'text-danger' : 'text-fg'"
      >
        {{ title }}
      </component>
      <p v-if="description" class="max-w-sm text-sm text-subtle">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="flex items-center gap-2">
      <slot />
    </div>
  </div>
</template>
