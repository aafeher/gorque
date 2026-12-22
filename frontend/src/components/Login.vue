<script setup>
  import { computed, nextTick, reactive, ref } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { useI18n } from 'vue-i18n';
  import { Lock, Mail } from '@lucide/vue';
  import { api, authToken } from '@/api/client';
  import { safeRedirect } from '@/api/session';
  import AuthLayout from './auth/AuthLayout.vue';
  import { authText, checkEmail, checkPassword, describeAuthError } from './auth/authForm';
  import BaseAlert from './ui/BaseAlert.vue';
  import BaseButton from './ui/BaseButton.vue';
  import BaseCheckbox from './ui/BaseCheckbox.vue';
  import BaseInput from './ui/BaseInput.vue';
  import BasePasswordInput from './ui/BasePasswordInput.vue';

  const emit = defineEmits(['authenticated']);
  const router = useRouter();
  const route = useRoute();
  const { t, te } = useI18n();
  const say = (message) => authText(t, te, message);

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
        <h1 class="text-2xl font-semibold tracking-tight text-fg">{{ t('auth.signIn.title') }}</h1>
        <p class="mt-1.5 text-muted">{{ t('auth.signIn.lead') }}</p>
      </div>

      <BaseAlert v-if="formError" tone="danger">{{ say(formError) }}</BaseAlert>
      <BaseAlert v-else-if="registered" tone="success">
        {{ t('auth.signIn.registered') }}
      </BaseAlert>
      <BaseAlert v-else-if="expired" tone="info" data-expired>
        {{ t('auth.signIn.expired') }}
      </BaseAlert>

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
        autocomplete="current-password"
        required
        :error="say(errors.password)"
        @update:model-value="errors.password = ''"
      />
      <BaseCheckbox v-model="keepSignedIn">{{ t('auth.signIn.keep') }}</BaseCheckbox>

      <BaseButton type="submit" size="lg" block :loading="loading">
        {{ t('auth.signIn.submit') }}
      </BaseButton>
      <p class="text-center text-sm text-muted">
        {{ t('auth.signIn.noAccount') }}
        <router-link to="/register" class="font-medium text-accent hover:text-accent-hover">
          {{ t('auth.signIn.create') }}
        </router-link>
      </p>
    </form>
  </AuthLayout>
</template>
