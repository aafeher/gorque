<script setup>
  // One section of the settings page (R15): a card with its heading and a line on what it
  // is for. The heading takes the focus when the section index jumps here.
  defineProps({
    id: { type: String, required: true },
    title: { type: String, required: true },
    lead: { type: String, default: '' },
  });
</script>

<template>
  <section
    :id="id"
    :aria-labelledby="`${id}-title`"
    data-settings-section
    class="flex scroll-mt-4 flex-col gap-3.5 rounded-lg border border-line bg-surface px-5 py-[18px] shadow-sm"
  >
    <div>
      <h2 :id="`${id}-title`" tabindex="-1" class="text-base font-semibold text-fg outline-none">
        {{ title }}
      </h2>
      <p v-if="lead" class="mt-1 text-[13px] text-muted">{{ lead }}</p>
    </div>
    <slot />
  </section>
</template>
