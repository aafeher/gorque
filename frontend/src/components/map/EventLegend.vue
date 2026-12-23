<script setup>
  // What the marks of the Events layer (R8) are: the kinds the route has, as they look on
  // the map (styles in DataMap.vue), or that it has none.
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';

  const props = defineProps({
    // The kinds on the map: 'maxSpeed', 'maxRpm', 'stop'.
    kinds: { type: Array, required: true },
  });
  const { t } = useI18n();
  const ORDER = ['maxSpeed', 'maxRpm', 'stop'];
  const present = computed(() => ORDER.filter((kind) => props.kinds.includes(kind)));
</script>

<template>
  <div
    role="group"
    aria-labelledby="event-legend-title"
    data-legend="events"
    class="pointer-events-none rounded border border-line bg-surface/90 px-2.5 py-2 shadow-sm"
  >
    <p id="event-legend-title" class="mb-1.5 text-[11px] font-medium text-fg-secondary">
      {{ t('map.events') }}
    </p>
    <ul v-if="present.length" class="flex flex-col gap-1.5 text-xs text-fg-secondary">
      <li v-for="kind in present" :key="kind" :data-kind="kind" class="flex items-center gap-2">
        <span class="gq-event-swatch" :class="`gq-event-${kind}`" aria-hidden="true"></span>
        {{ t(`map.event.${kind}`) }}
      </li>
    </ul>
    <p v-else class="max-w-[13rem] text-xs text-muted" data-no-events>{{ t('map.event.none') }}</p>
  </div>
</template>
