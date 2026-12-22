<script setup>
  import { computed, nextTick, reactive, ref } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { Lock, Mail } from '@lucide/vue';
  import { api, authToken } from '@/api/client';
  import { safeRedirect } from '@/api/session';
  import AuthLayout from './auth/AuthLayout.vue';
  import { checkEmail, checkPassword, describeAuthError } from './auth/authForm';
  import BaseAlert from './ui/BaseAlert.vue';
  import BaseButton from './ui/BaseButton.vue';
  import BaseCheckbox from './ui/BaseCheckbox.vue';
  import BaseInput from './ui/BaseInput.vue';
  import BasePasswordInput from './ui/BasePasswordInput.vue';

  const emit = defineEmits(['authenticated']);
  const router = useRouter();
  const route = useRoute();

  const email = ref('');
  const password = ref('');
  const keepSignedIn = ref(true);
  const loading = ref(false);
  const errors = reactive({ email: '', password: '' });
  const formError = ref('');
  // Set by the sign-up page when it could not sign the new account in by itself.
  const registered = computed(() => route.query.registered === '1');
  // Set by the app when the session ran out.
  const expired = computed(() => route.query.expired === '1');

  const fieldIds = { email: 'login-email', password: 'login-password' };

  async function focusField(name) {
    await nextTick();
    document.getElementById(fieldIds[name])?.focus();
  }

  async function signIn() {
    formError.value = '';
    errors.email = checkEmail(email.value);
    errors.password = checkPassword(password.value);
    if (errors.email || errors.password) {
      focusField(errors.email ? 'email' : 'password');
      return;
    }

    loading.value = true;
    try {
      const data = await api.login(email.value.trim(), password.value);
      authToken.set(data.token, { persist: keepSignedIn.value });
      emit('authenticated');
      // Back to the page the session ended on, or the one a link led to.
      await router.push(safeRedirect(route.query.redirect) || '/');
    } catch (err) {
      const { field, message } = describeAuthError(err);
      if (field) errors[field] = message;
      else formError.value = message;
      focusField(field || 'password');
    } finally {
      loading.value = false;
    }
  }
</script>

<template>
  <AuthLayout>
    <form class="flex flex-col gap-4" novalidate @submit.prevent="signIn">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-fg">Sign in</h1>
        <p class="mt-1.5 text-muted">Welcome back. Use the account your Torque app uploads to.</p>
      </div>

      <BaseAlert v-if="formError" tone="danger">{{ formError }}</BaseAlert>
      <BaseAlert v-else-if="registered" tone="success">
        Account created. Sign in to continue.
      </BaseAlert>
      <BaseAlert v-else-if="expired" tone="info" data-expired>
        Your session has expired. Sign in again to continue where you were.
      </BaseAlert>

      <BaseInput
        :id="fieldIds.email"
        v-model="email"
        type="email"
        label="Email"
        size="lg"
        :icon="Mail"
        autocomplete="email"
        required
        :error="errors.email"
        @update:model-value="errors.email = ''"
      />
      <BasePasswordInput
        :id="fieldIds.password"
        v-model="password"
        label="Password"
        size="lg"
        :icon="Lock"
        autocomplete="current-password"
        required
        :error="errors.password"
        @update:model-value="errors.password = ''"
      />
      <BaseCheckbox v-model="keepSignedIn">Keep me signed in on this device</BaseCheckbox>

      <BaseButton type="submit" size="lg" block :loading="loading">Sign in</BaseButton>
      <p class="text-center text-sm text-muted">
        No account yet?
        <router-link to="/register" class="font-medium text-accent hover:text-accent-hover">
          Create one
        </router-link>
      </p>
    </form>
  </AuthLayout>
</template>
