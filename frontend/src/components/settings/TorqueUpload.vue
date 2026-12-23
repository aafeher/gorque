<script setup>
  // What Torque Pro needs to upload to this account (R15): the webserver URL and the email,
  // each with a Copy button, and when the last upload came, from which vehicle.
  import { computed, onMounted, ref } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { TriangleAlert } from '@lucide/vue';
  import { isLocalAddress, uploadUrl } from '@/api/client';
  import { useRouteIndexStore } from '@/stores/routeIndexStore';
  import { formatDayTime, lastUploadOf } from '../routes/vehicleProfile';
  import CopyField from './CopyField.vue';

  defineProps({
    email: { type: String, required: true },
  });
  const { t } = useI18n();
  const index = useRouteIndexStore();
  const url = uploadUrl();
  const local = isLocalAddress(url);

  // The vehicles as they are now: their last uploads.
  const state = ref('loading'); // loading | ready | error
  onMounted(async () => {
    try {
      await index.loadVehicles();
      state.value = 'ready';
    } catch {
      state.value = 'error';
    }
  });

  const latest = computed(() => {
    let best = null;
    for (const vehicle of index.vehicles || []) {
      const at = lastUploadOf(vehicle);
      if (at && (!best || at > best.at)) best = { at, vehicle };
    }
    return best;
  });
  const status = computed(() => {
    if (state.value === 'error' && !latest.value) return t('settings.torque.failed');
    if (!latest.value) return state.value === 'loading' ? '' : t('settings.torque.none');
    return t('settings.torque.last', {
      time: formatDayTime(latest.value.at),
      vehicle: latest.value.vehicle.ProfileName || t('common.unnamedVehicle'),
    });
  });
</script>

<template>
  <div class="flex flex-col gap-3.5">
    <div class="flex flex-wrap gap-3.5">
      <div class="min-w-0 flex-[1_1_260px]">
        <CopyField id="torque-url" :label="t('settings.torque.url')" :value="url" />
      </div>
      <div class="min-w-0 flex-[1_1_260px]">
        <CopyField id="torque-email" :label="t('settings.torque.email')" :value="email" />
      </div>
    </div>
    <p v-if="local" data-local-url class="-mt-1 flex gap-2 text-[13px] text-warning">
      <TriangleAlert class="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
      {{ t('settings.torque.localUrl') }}
    </p>
    <p
      data-last-upload
      class="flex min-h-[20px] items-center gap-2.5 text-[13px] text-fg-secondary"
    >
      <span
        class="h-2 w-2 flex-none rounded-full"
        :class="latest ? 'bg-accent' : 'bg-line-strong'"
        aria-hidden="true"
      />
      {{ status }}
    </p>
  </div>
</template>
