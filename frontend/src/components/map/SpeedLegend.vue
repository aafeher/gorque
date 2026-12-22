<script setup>
  // What the route colours mean: five speed bands (--color-speed-1 … -5), and, when the
  // route has them, pieces without a speed reading and gaps without signal.
  import { useI18n } from 'vue-i18n';
  import { SPEED_BANDS } from './routeSpeed';

  defineProps({
    // 'obd' (the car's speed) or 'gps' (the phone's).
    source: { type: String, required: true },
    hasUnknown: { type: Boolean, default: false },
    hasGap: { type: Boolean, default: false },
  });
  const { t } = useI18n();
</script>

<template>
  <div
    role="group"
    aria-labelledby="speed-legend-title"
    data-legend="speed"
    class="pointer-events-none rounded border border-line bg-surface/90 px-2.5 py-2 shadow-sm"
  >
    <p class="mb-1.5 flex items-baseline justify-between gap-4 text-[11px]">
      <span id="speed-legend-title" class="font-medium text-fg-secondary">
        {{ t('map.speed')
        }}<span class="sr-only">{{ source === 'gps' ? ' (GPS)' : ' (OBD)' }}</span>
      </span>
      <span class="font-mono text-[10px] text-muted" aria-hidden="true">
        km/h · {{ source === 'gps' ? 'GPS' : 'OBD' }}
      </span>
    </p>
    <ul class="grid grid-cols-5 gap-0.5">
      <li v-for="band in SPEED_BANDS" :key="band.band" :data-band="band.band" class="w-8">
        <span
          class="block h-1.5 rounded-sm"
          :style="{ background: `rgb(var(--color-speed-${band.band}))` }"
          aria-hidden="true"
        ></span>
        <span class="mt-1 block font-mono text-[10px] leading-none text-muted" aria-hidden="true">
          {{ band.from }}
        </span>
        <span class="sr-only">{{ t(`map.band.b${band.band}`) }}</span>
      </li>
    </ul>
    <ul
      v-if="hasUnknown || hasGap"
      class="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] leading-none text-muted"
    >
      <li v-if="hasUnknown" data-extra="unknown" class="flex items-center gap-1.5">
        <span class="block h-1.5 w-4 rounded-sm bg-faint" aria-hidden="true"></span>
        {{ t('map.noReading') }}
      </li>
      <li v-if="hasGap" data-extra="gap" class="flex items-center gap-1.5">
        <span class="block w-4 border-t-2 border-dashed border-faint" aria-hidden="true"></span>
        {{ t('map.noSignal') }}
      </li>
    </ul>
  </div>
</template>
