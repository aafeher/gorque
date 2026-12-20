<script setup>
  defineProps({
    icon: { type: [Object, Function], default: null },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    tone: { type: String, default: 'neutral', validator: (v) => ['neutral', 'danger'].includes(v) },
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
      <p class="text-sm font-medium" :class="tone === 'danger' ? 'text-danger' : 'text-fg'">
        {{ title }}
      </p>
      <p v-if="description" class="max-w-sm text-sm text-subtle">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="flex items-center gap-2">
      <slot />
    </div>
  </div>
</template>
