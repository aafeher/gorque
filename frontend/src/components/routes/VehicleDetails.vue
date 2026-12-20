<script setup>
  // The vehicle's profile as Torque uploads it, folded away under the route. It moves to
  // the vehicles page later; clearer labels and groups come in the next step.
  import { computed } from 'vue';
  import { Car, ChevronDown } from '@lucide/vue';

  const props = defineProps({
    device: { type: Object, required: true },
  });

  const hidden = [
    'DeviceID',
    'ProfileName',
    'ProfileVehicleType',
    'LicensePlate',
    'EngineType',
    'ManufactureYear',
    'RegisterDate',
    'Status',
  ];
  const details = computed(() =>
    Object.entries(props.device).filter(([key]) => !hidden.includes(key))
  );
</script>

<template>
  <details class="group rounded-lg border border-line bg-surface shadow-sm">
    <summary
      class="flex min-h-[52px] cursor-pointer list-none items-center gap-3 rounded-lg px-4 py-2 hover:bg-raised [&::-webkit-details-marker]:hidden"
    >
      <Car class="h-[18px] w-[18px] flex-none text-muted" aria-hidden="true" />
      <span class="whitespace-nowrap text-[15px] font-semibold text-fg">Vehicle details</span>
      <span class="min-w-0 truncate font-mono text-xs text-muted">
        {{ device.ProfileName || 'Unnamed vehicle' }} · {{ device.DeviceID }}
      </span>
      <ChevronDown
        class="ml-auto h-4 w-4 flex-none text-muted transition-transform group-open:rotate-180"
        aria-hidden="true"
      />
    </summary>
    <dl class="grid grid-cols-1 gap-3 border-t border-line p-4 sm:grid-cols-2 xl:grid-cols-3">
      <div v-for="[key, value] in details" :key="key" class="min-w-0 rounded bg-raised p-3">
        <dt class="text-sm text-subtle">{{ key }}</dt>
        <dd class="break-words font-mono font-medium text-fg">{{ value || 'N/A' }}</dd>
      </div>
    </dl>
  </details>
</template>
