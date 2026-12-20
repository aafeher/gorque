<script setup>
  import { ref } from 'vue';
  import { useRouter } from 'vue-router';
  import { api, authToken } from '@/api/client';
  import BaseButton from './ui/BaseButton.vue';
  import BaseCard from './ui/BaseCard.vue';
  import BaseInput from './ui/BaseInput.vue';

  const email = ref('');
  const password = ref('');
  const loading = ref(false);
  const router = useRouter();
  const emit = defineEmits(['authenticated']);

  async function login() {
    loading.value = true;
    try {
      const data = await api.login(email.value, password.value);
      authToken.set(data.token);
      emit('authenticated');
      await router.push('/');
    } catch (err) {
      alert(err.message);
    } finally {
      loading.value = false;
    }
  }
</script>

<template>
  <div class="mx-auto w-full max-w-sm px-4 py-12">
    <BaseCard>
      <h1 class="mb-6 text-lg font-semibold text-fg">Login</h1>
      <form class="space-y-4" @submit.prevent="login">
        <BaseInput v-model="email" type="email" label="Email" autocomplete="email" required />
        <BaseInput
          v-model="password"
          type="password"
          label="Password"
          autocomplete="current-password"
          required
        />
        <BaseButton type="submit" block :loading="loading">Login</BaseButton>
      </form>
      <template #footer>
        <p class="text-sm text-muted">
          Don't have an account yet?
          <router-link to="/register" class="font-medium text-accent hover:text-accent-hover"
            >Sign up!</router-link
          >
        </p>
      </template>
    </BaseCard>
  </div>
</template>
