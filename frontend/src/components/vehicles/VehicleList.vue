<script setup>
  // The vehicles of the account (R16): each with its routes and distance; the one on show
  // marked. Under them a note on how a new one comes: with its first upload from Torque.
  import { useI18n } from 'vue-i18n';
  import { Car, Plus } from '@lucide/vue';
  import BaseSkeleton from '../ui/BaseSkeleton.vue';

  defineProps({
    vehicles: { type: Array, required: true },
    selectedId: { type: String, default: null },
    // vehicle id -> "42 routes · 308 km" (or nothing yet: a placeholder shows).
    lines: { type: Object, default: () => ({}) },
  });
  const emit = defineEmits(['select']);
  const { t } = useI18n();
  const name = (vehicle) => vehicle.ProfileName || t('common.unnamedVehicle');
</script>

<template>
  <div class="flex flex-col gap-3">
    <ul v-if="vehicles.length" :aria-label="t('vehicles.list')" class="flex flex-col gap-2">
      <li v-for="vehicle in vehicles" :key="vehicle.DeviceID">
        <button
          type="button"
          :data-vehicle-id="vehicle.DeviceID"
          :aria-current="vehicle.DeviceID === selectedId ? 'true' : undefined"
          class="flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors"
          :class="
            vehicle.DeviceID === selectedId
              ? 'border-line-strong bg-raised'
              : 'border-line bg-surface hover:border-line-strong hover:bg-raised'
          "
          @click="emit('select', vehicle)"
        >
          <span
            class="flex h-9 w-9 flex-none items-center justify-center rounded"
            :class="
              vehicle.DeviceID === selectedId ? 'bg-surface text-accent' : 'bg-raised text-muted'
            "
          >
            <Car class="h-5 w-5" aria-hidden="true" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block truncate font-semibold text-fg">{{ name(vehicle) }}</span>
            <span
              v-if="lines[vehicle.DeviceID]"
              data-vehicle-line
              class="block truncate font-mono text-xs text-muted"
            >
              {{ lines[vehicle.DeviceID] }}
            </span>
            <BaseSkeleton v-else class="mt-1 h-3 w-28" />
          </span>
        </button>
      </li>
    </ul>

    <div
      data-add-vehicle
      class="flex items-start gap-3 rounded-lg border border-dashed border-line-strong p-3 text-[13px] text-muted"
    >
      <span
        class="flex h-9 w-9 flex-none items-center justify-center rounded border border-line-strong text-subtle"
        aria-hidden="true"
      >
        <Plus class="h-[18px] w-[18px]" />
      </span>
      <p>
        <span class="block text-sm font-semibold text-fg">{{ t('vehicles.add') }}</span>
        {{ t('vehicles.addText') }}
      </p>
    </div>
  </div>
</template>
