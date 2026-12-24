<script setup>
  // Speed | Events (R8), over the map's top left corner: what the route shows. On phones the
  // map's buttons offer the same in a menu (MapControls).
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';
  import BaseSegmented from '@/components/ui/BaseSegmented.vue';
  import { mapLayer, setMapLayer } from './mapLayer';

  const { t } = useI18n();
  const options = computed(() => [
    { value: 'speed', label: t('map.speed') },
    { value: 'events', label: t('map.events') },
  ]);
</script>

<template>
  <BaseSegmented
    :label="t('map.layer')"
    :options="options"
    :model-value="mapLayer"
    class="shadow-sm"
    data-map-layer
    @update:model-value="setMapLayer"
  />
</template>
