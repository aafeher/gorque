<script setup>
  // Any address the app doesn't know.
  import { useRoute } from 'vue-router';
  import { useI18n } from 'vue-i18n';
  import { Compass } from '@lucide/vue';
  import BaseButton from './ui/BaseButton.vue';
  import BaseEmptyState from './ui/BaseEmptyState.vue';

  defineProps({
    token: { type: String, default: null },
  });
  // Declared so the listeners App passes to every page do not land on the root element.
  defineEmits(['authenticated', 'logout']);
  const route = useRoute();
  const { t } = useI18n();
</script>

<template>
  <main id="main" class="flex items-center justify-center p-6 focus:outline-none">
    <BaseEmptyState
      :icon="Compass"
      :title="t('page.notFound')"
      title-tag="h1"
      :description="t('notFound.text', { path: route.path })"
      class="py-24"
    >
      <BaseButton v-if="token" to="/" variant="secondary" size="sm">{{
        t('notFound.dashboard')
      }}</BaseButton>
      <BaseButton v-else to="/login" variant="secondary" size="sm">{{
        t('nav.signIn')
      }}</BaseButton>
    </BaseEmptyState>
  </main>
</template>
