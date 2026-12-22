<script setup>
  // The selected vehicle as a button; it opens a menu of all vehicles.
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { Car, Check, ChevronsUpDown } from '@lucide/vue';
  import BaseMenu from '../ui/BaseMenu.vue';
  import { vehicleSummary } from './vehicleProfile';

  const props = defineProps({
    vehicles: { type: Array, required: true },
    selectedId: { type: String, default: null },
  });
  const emit = defineEmits(['select']);
  const { t } = useI18n();

  const selected = computed(() => props.vehicles.find((v) => v.DeviceID === props.selectedId));
  const name = (vehicle) => vehicle?.ProfileName || t('common.unnamedVehicle');

  function choose(vehicle, close) {
    close({ focusTrigger: true });
    if (vehicle.DeviceID !== props.selectedId) emit('select', vehicle);
  }
</script>

<template>
  <BaseMenu :label="t('vehicle.menu')" panel-class="left-0 w-full">
    <template #trigger="{ attrs }">
      <button
        v-bind="attrs"
        type="button"
        class="flex w-full items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-raised"
        :aria-label="t('vehicle.change', { name: name(selected) })"
      >
        <span
          class="flex h-9 w-9 flex-none items-center justify-center rounded bg-raised text-accent"
        >
          <Car class="h-5 w-5" aria-hidden="true" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block truncate font-semibold text-fg">{{ name(selected) }}</span>
          <span class="block truncate font-mono text-xs text-subtle">
            {{ vehicleSummary(selected) }}
          </span>
        </span>
        <ChevronsUpDown class="h-4 w-4 flex-none text-subtle" aria-hidden="true" />
      </button>
    </template>

    <template #default="{ close }">
      <p class="px-3 pb-1 pt-1.5 text-xs font-medium text-subtle" aria-hidden="true">
        {{ vehicles.length === 1 ? '1 vehicle' : `${vehicles.length} vehicles` }}
      </p>
      <button
        v-for="vehicle in vehicles"
        :key="vehicle.DeviceID"
        type="button"
        role="menuitemradio"
        :aria-label="[name(vehicle), vehicleSummary(vehicle)].filter(Boolean).join(', ')"
        :aria-checked="vehicle.DeviceID === selectedId"
        class="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-raised focus:bg-raised focus:outline-none"
        @click="choose(vehicle, close)"
      >
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm text-fg">{{ name(vehicle) }}</span>
          <span class="block truncate font-mono text-xs text-subtle">
            {{ vehicleSummary(vehicle) }}
          </span>
        </span>
        <Check
          v-if="vehicle.DeviceID === selectedId"
          class="h-4 w-4 flex-none text-accent"
          aria-hidden="true"
        />
      </button>
    </template>
  </BaseMenu>
</template>
