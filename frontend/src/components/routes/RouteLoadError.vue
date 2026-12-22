<script setup>
  // The route's records could not be loaded: one note for the whole route (the map, the
  // tiles and the charts wait quietly), why, and a way to try again. Offline, it tries
  // again by itself once the connection is back.
  import { computed, onMounted, onUnmounted } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { RotateCw } from '@lucide/vue';
  import { describeError } from '@/api/errors';
  import BaseAlert from '../ui/BaseAlert.vue';
  import BaseButton from '../ui/BaseButton.vue';

  const props = defineProps({
    error: { type: Object, required: true },
  });
  const emit = defineEmits(['retry']);
  const { t } = useI18n();

  const text = computed(
    () => describeError(props.error) || { kind: 'other', message: '', detail: '' }
  );
  const onOnline = () => {
    if (text.value.kind === 'offline') emit('retry');
  };
  onMounted(() => window.addEventListener('online', onOnline));
  onUnmounted(() => window.removeEventListener('online', onOnline));
</script>

<template>
  <BaseAlert tone="danger" data-route-error>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div class="min-w-0 flex-1">
        <p class="font-medium text-fg">{{ t('route.loadFailed') }}</p>
        <p class="text-fg-secondary">{{ text.message }}</p>
        <p v-if="text.detail" class="mt-0.5 font-mono text-xs text-subtle">
          {{ t('common.serverSaid', { detail: text.detail }) }}
        </p>
      </div>
      <BaseButton variant="secondary" size="sm" :icon="RotateCw" @click="emit('retry')">
        {{ t('common.tryAgain') }}
      </BaseButton>
    </div>
  </BaseAlert>
</template>
