<script setup>
  import { nextTick, reactive, ref } from 'vue';
  import { useRouter } from 'vue-router';
  import { useI18n } from 'vue-i18n';
  import { Lock, Mail } from '@lucide/vue';
  import { api, authToken } from '@/api/client';
  import AuthLayout from './auth/AuthLayout.vue';
  import {
    PASSWORD_MIN,
    authText,
    checkEmail,
    checkPassword,
    describeAuthError,
  } from './auth/authForm';
  import BaseAlert from './ui/BaseAlert.vue';
  import BaseButton from './ui/BaseButton.vue';
  import BaseInput from './ui/BaseInput.vue';
  import BasePasswordInput from './ui/BasePasswordInput.vue';

  const emit = defineEmits(['authenticated']);
  const router = useRouter();
  const { t, te } = useI18n();
  const say = (message) => authText(t, te, message);

  const email = ref('');
  const password = ref('');
  const loading = ref(false);
  const errors = reactive({ email: '', password: '' });
  const formError = ref('');

  const fieldIds = { email: 'register-email', password: 'register-password' };

  async function focusField(name) {
    await nextTick();
    document.getElementById(fieldIds[name])?.focus();
  }

  async function createAccount() {
    formError.value = '';
    errors.email = checkEmail(email.value);
    errors.password = checkPassword(password.value, { newPassword: true });
    if (errors.email || errors.password) {
      focusField(errors.email ? 'email' : 'password');
      return;
    }

    loading.value = true;
    try {
      await api.register(email.value.trim(), password.value);
    } catch (err) {
      const { field, message } = describeAuthError(err);
      if (field) errors[field] = message;
      else formError.value = message;
      focusField(field || 'email');
      loading.value = false;
      return;
    }

    // The account exists: sign it in straight away. If that fails (for example the
    // sign-in rate limit), the sign-in page takes over with a note.
    try {
      const data = await api.login(email.value.trim(), password.value);
      authToken.set(data.token, { persist: true });
      emit('authenticated');
      await router.push('/');
    } catch {
      await router.push({ path: '/login', query: { registered: '1' } });
    } finally {
      loading.value = false;
    }
  }
</script>

<template>
  <AuthLayout>
    <form class="flex flex-col gap-4" novalidate @submit.prevent="createAccount">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-fg">
          {{ t('auth.register.title') }}
        </h1>
        <p class="mt-1.5 text-muted">{{ t('auth.register.lead') }}</p>
      </div>

      <BaseAlert v-if="formError" tone="danger">{{ say(formError) }}</BaseAlert>

      <BaseInput
        :id="fieldIds.email"
        v-model="email"
        type="email"
        :label="t('auth.email')"
        size="lg"
        :icon="Mail"
        autocomplete="email"
        required
        :error="say(errors.email)"
        @update:model-value="errors.email = ''"
      />
      <BasePasswordInput
        :id="fieldIds.password"
        v-model="password"
        :label="t('auth.password')"
        size="lg"
        :icon="Lock"
        autocomplete="new-password"
        required
        :hint="t('auth.register.hint', { min: PASSWORD_MIN })"
        :error="say(errors.password)"
        @update:model-value="errors.password = ''"
      />

      <BaseButton type="submit" size="lg" block :loading="loading">
        {{ t('auth.register.submit') }}
      </BaseButton>
      <p class="text-center text-sm text-muted">
        {{ t('auth.register.haveAccount') }}
        <router-link to="/login" class="font-medium text-accent hover:text-accent-hover">
          {{ t('auth.register.signIn') }}
        </router-link>
      </p>
    </form>
  </AuthLayout>
</template>
