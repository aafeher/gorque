<script setup>
  // The map's buttons, top right: zoom in and out, fit the whole route, full screen, and a
  // compass that appears when the map is turned (right-drag, two fingers) to turn it back
  // north. Each label is the accessible name and shows as a tooltip on hover and keyboard
  // focus, like the navigation rail's. On phones a layers menu follows full screen (in its
  // box, as the design has it): what the route shows (R8), which wider screens switch over
  // the map's top left (MapLayerSwitch).
  import { computed, onBeforeUnmount, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { Check, Compass, Layers, Maximize, Minimize, Minus, Plus, Route } from '@lucide/vue';
  import BaseMenu from '@/components/ui/BaseMenu.vue';
  import { MAP_LAYERS, mapLayer, setMapLayer } from './mapLayer';

  const props = defineProps({
    // The MapLibre map (null until it exists).
    map: { type: Object, default: null },
    fullscreen: { type: Boolean, default: false },
    // What "fit" shows (the route, or all the routes compared).
    fitLabel: { type: String, default: null },
    // The phones' layers menu: only where the route has layers to show.
    layers: { type: Boolean, default: true },
  });
  const emit = defineEmits(['fit', 'toggle-fullscreen']);
  const { t } = useI18n();

  const zoom = ref(0);
  const minZoom = ref(0);
  const maxZoom = ref(22);
  const bearing = ref(0);
  const pitch = ref(0);

  function sync() {
    const map = props.map;
    if (!map) return;
    zoom.value = map.getZoom();
    minZoom.value = map.getMinZoom();
    maxZoom.value = map.getMaxZoom();
    bearing.value = map.getBearing();
    pitch.value = map.getPitch();
  }

  watch(
    () => props.map,
    (map, previous) => {
      previous?.off('move', sync);
      map?.on('move', sync);
      sync();
    },
    { immediate: true }
  );
  onBeforeUnmount(() => props.map?.off('move', sync));

  const layerName = (layer) => (layer === 'events' ? t('map.events') : t('map.speed'));
  function chooseLayer(layer, close) {
    close({ focusTrigger: true });
    setMapLayer(layer);
  }

  const turned = computed(() => Math.abs(bearing.value) > 0.5 || Math.abs(pitch.value) > 0.5);

  const groups = computed(() => [
    [
      {
        id: 'zoom-in',
        icon: Plus,
        label: t('map.zoomIn'),
        disabled: zoom.value >= maxZoom.value - 0.01,
        run: () => props.map?.zoomIn(),
      },
      {
        id: 'zoom-out',
        icon: Minus,
        label: t('map.zoomOut'),
        disabled: zoom.value <= minZoom.value + 0.01,
        run: () => props.map?.zoomOut(),
      },
    ],
    [
      { id: 'fit', icon: Route, label: props.fitLabel || t('map.fit'), run: () => emit('fit') },
      {
        id: 'fullscreen',
        icon: props.fullscreen ? Minimize : Maximize,
        label: props.fullscreen ? t('map.exitFullscreen') : t('map.fullscreen'),
        run: () => emit('toggle-fullscreen'),
      },
    ],
    ...(turned.value
      ? [
          [
            {
              id: 'north',
              icon: Compass,
              label: t('map.north'),
              // The needle points where north is.
              rotate: -bearing.value - 45,
              run: () => props.map?.resetNorthPitch(),
            },
          ],
        ]
      : []),
  ]);
</script>

<template>
  <div role="group" :aria-label="t('map.controls')" class="flex flex-col items-end gap-2">
    <div
      v-for="(group, index) in groups"
      :key="index"
      class="flex flex-col divide-y divide-line rounded border border-line bg-surface shadow-sm"
    >
      <div v-for="button in group" :key="button.id" class="group relative">
        <button
          type="button"
          :data-control="button.id"
          :aria-label="button.label"
          :disabled="button.disabled"
          class="peer flex h-9 w-9 items-center justify-center text-muted transition-colors hover:bg-raised hover:text-fg focus-visible:outline-offset-0 disabled:cursor-default disabled:text-faint disabled:hover:bg-transparent"
          @click="button.run"
        >
          <component
            :is="button.icon"
            class="h-[18px] w-[18px]"
            :style="
              button.rotate === undefined ? null : { transform: `rotate(${button.rotate}deg)` }
            "
            aria-hidden="true"
          />
        </button>
        <span
          class="pointer-events-none absolute right-full top-1/2 z-50 mr-2 -translate-y-1/2 whitespace-nowrap rounded border border-line bg-raised px-2 py-1 text-xs font-medium text-fg opacity-0 shadow-lg transition-opacity group-hover:opacity-100 peer-focus-visible:opacity-100"
          aria-hidden="true"
        >
          {{ button.label }}
        </span>
      </div>
      <BaseMenu
        v-if="index === 1 && layers"
        :label="t('map.layers')"
        panel-class="w-44"
        class="md:hidden"
      >
        <template #trigger="{ attrs }">
          <div class="group relative">
            <button
              v-bind="attrs"
              type="button"
              data-control="layers"
              :aria-label="t('map.layers')"
              class="peer flex h-9 w-9 items-center justify-center text-muted transition-colors hover:bg-raised hover:text-fg focus-visible:outline-offset-0"
            >
              <Layers class="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
            <span
              class="pointer-events-none absolute right-full top-1/2 z-50 mr-2 -translate-y-1/2 whitespace-nowrap rounded border border-line bg-raised px-2 py-1 text-xs font-medium text-fg opacity-0 shadow-lg transition-opacity group-hover:opacity-100 peer-focus-visible:opacity-100"
              aria-hidden="true"
            >
              {{ t('map.layers') }}
            </span>
          </div>
        </template>
        <template #default="{ close }">
          <button
            v-for="layer in MAP_LAYERS"
            :key="layer"
            type="button"
            role="menuitemradio"
            :aria-checked="mapLayer === layer"
            class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-raised hover:text-fg focus:bg-raised focus:text-fg focus:outline-none"
            :class="mapLayer === layer ? 'text-fg' : 'text-fg-secondary'"
            :data-layer-item="layer"
            @click="chooseLayer(layer, close)"
          >
            <span class="flex-1">{{ layerName(layer) }}</span>
            <Check v-if="mapLayer === layer" class="h-4 w-4 text-accent" aria-hidden="true" />
          </button>
        </template>
      </BaseMenu>
    </div>
  </div>
</template>
