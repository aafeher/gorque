<script setup>
  // The vehicle on show (R16): its name, the start of its device id, when it last uploaded,
  // and the way to its routes on the dashboard. On a phone also the way back to the list.
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { ArrowLeft, ArrowRight, Car } from '@lucide/vue';
  import BaseButton from '../ui/BaseButton.vue';
  import { formatDayTime, lastUploadOf } from '../routes/vehicleProfile';

  const props = defineProps({
    device: { type: Object, required: true },
  });
  const emit = defineEmits(['back']);
  const { t } = useI18n();

  const name = computed(() => props.device.ProfileName || t('common.unnamedVehicle'));
  const shortId = computed(() => `${String(props.device.DeviceID || '').slice(0, 8)}…`);
  const upload = computed(() => {
    const last = lastUploadOf(props.device);
    return last ? t('vehicles.lastUpload', { time: formatDayTime(last) }) : t('vehicles.noUpload');
  });
</script>

<template>
  <header class="flex flex-wrap items-center gap-x-3.5 gap-y-3">
    <button
      type="button"
      class="-ml-2 inline-flex h-10 basis-full items-center gap-1.5 self-start rounded px-2 text-sm font-medium text-accent hover:bg-raised lg:hidden"
      @click="emit('back')"
    >
      <ArrowLeft class="h-4 w-4" aria-hidden="true" />
      {{ t('vehicles.back') }}
    </button>
    <span
      class="flex h-12 w-12 flex-none items-center justify-center rounded bg-raised text-accent"
      aria-hidden="true"
    >
      <Car class="h-6 w-6" />
    </span>
    <!-- At least 240 px for the name: on a phone the button goes on a row of its own. -->
    <div class="min-w-0 flex-[1_1_240px]">
      <!-- A new vehicle: the name fades in (7.2). -->
      <h1 :key="device.DeviceID" class="gq-enter truncate text-xl font-semibold tracking-tight">
        {{ name }}
      </h1>
      <p class="mt-1 flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-muted">
        <span class="font-mono" data-device-short>{{ t('vehicles.device', { id: shortId }) }}</span>
        <span class="inline-flex items-center gap-1.5" data-last-upload>
          <span class="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
          {{ upload }}
        </span>
      </p>
    </div>
    <BaseButton
      :to="{ path: '/', query: { vehicle: device.DeviceID } }"
      class="max-sm:w-full"
      data-show-routes
    >
      {{ t('vehicles.showRoutes') }}
      <ArrowRight class="h-4 w-4" aria-hidden="true" />
    </BaseButton>
  </header>
</template>
