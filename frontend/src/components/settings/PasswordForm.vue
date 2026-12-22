<script setup>
  // A new password (R15): the current one, then the new one twice. Checked here first, then
  // by the server; each message at the field it is about, focus there. You stay signed in.
  import { nextTick, reactive, ref } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { api } from '@/api/client';
  import { say } from '@/i18n';
  import { useToastStore } from '@/stores/toastStore';
  import { PASSWORD_MIN } from '../auth/authForm';
  import { checkPasswordChange, describeProfileError } from '../profile/profileForm';
  import BaseAlert from '../ui/BaseAlert.vue';
  import BaseButton from '../ui/BaseButton.vue';
  import BasePasswordInput from '../ui/BasePasswordInput.vue';

  defineProps({
    // For password managers: whose password this is.
    email: { type: String, required: true },
  });
  const { t } = useI18n();
  const toasts = useToastStore();

  const fieldIds = {
    current: 'profile-current-password',
    next: 'profile-new-password',
    confirm: 'profile-confirm-password',
  };
  const password = reactive({ current: '', next: '', confirm: '' });
  const errors = reactive({ current: '', next: '', confirm: '' });
  const formError = ref('');
  const saving = ref(false);

  function onInput(field) {
    errors[field] = '';
    formError.value = '';
  }

  async function focusField(field) {
    await nextTick();
    document.getElementById(fieldIds[field])?.focus();
  }

  async function change() {
    if (saving.value) return;
    formError.value = '';
    Object.assign(errors, checkPasswordChange(password));
    const first = Object.keys(fieldIds).find((field) => errors[field]);
    if (first) return focusField(first);
    saving.value = true;
    try {
      await api.updateProfilePassword(password.current, password.next);
      Object.assign(password, { current: '', next: '', confirm: '' });
      toasts.show({
        id: 'profile-password',
        tone: 'success',
        timeout: 4000,
        message: 'profile.password.changed',
      });
    } catch (err) {
      const { field, message } = describeProfileError(err);
      if (field in errors) {
        errors[field] = message;
        focusField(field);
      } else {
        formError.value = message;
      }
    } finally {
      saving.value = false;
    }
  }
</script>

<template>
  <form class="flex flex-col gap-3.5" novalidate @submit.prevent="change">
    <BaseAlert v-if="formError" tone="danger">{{ say(formError) }}</BaseAlert>
    <input
      type="email"
      autocomplete="username"
      :value="email"
      hidden
      readonly
      tabindex="-1"
      aria-hidden="true"
    />
    <div class="flex flex-wrap gap-3.5">
      <div class="min-w-0 flex-[1_1_240px]">
        <BasePasswordInput
          :id="fieldIds.current"
          v-model="password.current"
          :label="t('profile.password.current')"
          autocomplete="current-password"
          :error="say(errors.current)"
          @update:model-value="onInput('current')"
        />
      </div>
      <!-- keeps the current password on a row of its own where two fit -->
      <div class="hidden flex-[1_1_240px] sm:block" aria-hidden="true" />
    </div>
    <div class="flex flex-wrap gap-3.5">
      <div class="min-w-0 flex-[1_1_240px]">
        <BasePasswordInput
          :id="fieldIds.next"
          v-model="password.next"
          :label="t('profile.password.next')"
          autocomplete="new-password"
          :hint="t('profile.password.hint', { min: PASSWORD_MIN })"
          :error="say(errors.next)"
          @update:model-value="onInput('next')"
        />
      </div>
      <div class="min-w-0 flex-[1_1_240px]">
        <BasePasswordInput
          :id="fieldIds.confirm"
          v-model="password.confirm"
          :label="t('profile.password.confirm')"
          autocomplete="new-password"
          :error="say(errors.confirm)"
          @update:model-value="onInput('confirm')"
        />
      </div>
    </div>
    <div class="flex justify-end border-t border-line pt-3.5">
      <BaseButton type="submit" :loading="saving">{{ t('profile.password.submit') }}</BaseButton>
    </div>
  </form>
</template>
