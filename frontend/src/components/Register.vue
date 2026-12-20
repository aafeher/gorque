<script setup>
  import { ref } from 'vue';
  import { useRouter } from 'vue-router';
  import { api } from '@/api/client';

  const email = ref('');
  const password = ref('');
  const router = useRouter();

  async function register() {
    try {
      await api.register(email.value, password.value);
      alert('Registration successful, please log in now.');
      await router.push('/login');
    } catch (err) {
      alert(err.message);
    }
  }
</script>

<template>
  <div class="p-4 max-w-md mx-auto">
    <h1 class="text-xl font-bold mb-4 text-fg">Sign up</h1>
    <form @submit.prevent="register">
      <input v-model="email" type="email" placeholder="Email" class="input mb-2 w-full" />
      <input v-model="password" type="password" placeholder="Password" class="input mb-2 w-full" />
      <button type="submit" class="btn w-full">Sign up</button>
    </form>
    <div class="mt-4 text-muted">
      <router-link to="/login" class="text-accent hover:text-accent-hover"
        >Already have an account? Log in!
      </router-link>
    </div>
  </div>
</template>

<style scoped>
  .input {
    border: 1px solid rgb(var(--color-line-control));
    padding: 8px;
    border-radius: var(--radius);
    background-color: rgb(var(--color-field));
    color: rgb(var(--color-fg));
  }

  .input::placeholder {
    color: rgb(var(--color-faint));
  }

  .btn {
    padding: 8px 12px;
    border: none;
    border-radius: var(--radius);
    background-color: rgb(var(--color-accent));
    color: rgb(var(--color-accent-fg));
  }

  .btn:hover {
    background-color: rgb(var(--color-accent-hover));
  }
</style>
