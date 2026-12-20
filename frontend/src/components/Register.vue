<script setup>
  import { ref } from 'vue';
  import { useRouter } from 'vue-router';
  import { api } from '@/api/client';
  import BaseButton from './ui/BaseButton.vue';
  import BaseCard from './ui/BaseCard.vue';
  import BaseInput from './ui/BaseInput.vue';

  const email = ref('');
  const password = ref('');
  const loading = ref(false);
  const router = useRouter();

  async function register() {
    loading.value = true;
    try {
      await api.register(email.value, password.value);
      alert('Registration successful, please log in now.');
      await router.push('/login');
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
      <h1 class="mb-6 text-lg font-semibold text-fg">Sign up</h1>
      <form class="space-y-4" @submit.prevent="register">
        <BaseInput v-model="email" type="email" label="Email" autocomplete="email" required />
        <BaseInput
          v-model="password"
          type="password"
          label="Password"
          autocomplete="new-password"
          required
        />
        <BaseButton type="submit" block :loading="loading">Sign up</BaseButton>
      </form>
      <template #footer>
        <p class="text-sm text-muted">
          Already have an account?
          <router-link to="/login" class="font-medium text-accent hover:text-accent-hover"
            >Log in!</router-link
          >
        </p>
      </template>
    </BaseCard>
  </div>
</template>
