<script setup>
  // Any address the app doesn't know.
  import { useRoute } from 'vue-router';
  import { Compass } from '@lucide/vue';
  import BaseButton from './ui/BaseButton.vue';
  import BaseEmptyState from './ui/BaseEmptyState.vue';

  defineProps({
    token: { type: String, default: null },
  });
  // Declared so the listeners App passes to every page do not land on the root element.
  defineEmits(['authenticated', 'logout']);
  const route = useRoute();
</script>

<template>
  <main class="flex items-center justify-center p-6">
    <BaseEmptyState
      :icon="Compass"
      title="Page not found"
      :description="`There's no page at ${route.path}.`"
      class="py-24"
    >
      <BaseButton v-if="token" to="/" variant="secondary" size="sm">Go to the dashboard</BaseButton>
      <BaseButton v-else to="/login" variant="secondary" size="sm">Sign in</BaseButton>
    </BaseEmptyState>
  </main>
</template>
