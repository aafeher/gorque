<script setup>
  // The profile (R15): the name, which can change, and the email, which can't (Torque
  // uploads with it). A saved name says so in a toast; what went wrong stays by the form,
  // at the field when it is about the field. Errors are kept as messages (say), so one on
  // show follows a language switch.
  import { computed, nextTick, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { say } from '@/i18n';
  import { useAccountStore } from '@/stores/accountStore';
  import { useToastStore } from '@/stores/toastStore';
  import { checkName, describeProfileError } from '../profile/profileForm';
  import BaseAlert from '../ui/BaseAlert.vue';
  import BaseButton from '../ui/BaseButton.vue';
  import BaseInput from '../ui/BaseInput.vue';

  const props = defineProps({
    user: { type: Object, required: true },
  });
  const { t } = useI18n();
  const account = useAccountStore();
  const toasts = useToastStore();

  // The field follows the saved name until it is edited.
  const name = ref('');
  const nameError = ref('');
  const formError = ref('');
  const saving = ref(false);
  const savedName = computed(() => props.user.name || '');
  const changed = computed(() => name.value.trim() !== savedName.value);
  let edited = false;
  watch(
    savedName,
    (saved) => {
      if (!edited) name.value = saved;
    },
    { immediate: true }
  );

  function onInput() {
    edited = true;
    nameError.value = '';
    formError.value = '';
  }

  async function focusName() {
    await nextTick();
    document.getElementById('profile-name')?.focus();
  }

  async function save() {
    if (saving.value) return;
    formError.value = '';
    const next = name.value.trim();
    nameError.value = checkName(next);
    if (nameError.value) return focusName();
    if (next === savedName.value) return;
    saving.value = true;
    try {
      await account.rename(next);
      name.value = next;
      edited = false;
      toasts.show({
        id: 'profile-name',
        tone: 'success',
        timeout: 4000,
        message: next ? 'profile.name.saved' : 'profile.name.removed',
      });
    } catch (err) {
      const { field, message } = describeProfileError(err);
      if (field === 'name') {
        nameError.value = message;
        focusName();
      } else {
        formError.value = message;
      }
    } finally {
      saving.value = false;
    }
  }
</script>

<template>
  <form class="flex flex-col gap-3.5" novalidate @submit.prevent="save">
    <BaseAlert v-if="formError" tone="danger">{{ say(formError) }}</BaseAlert>
    <div class="flex flex-wrap gap-3.5">
      <div class="min-w-0 flex-[1_1_240px]">
        <BaseInput
          id="profile-name"
          v-model="name"
          :label="t('profile.name.label')"
          autocomplete="name"
          :hint="t('profile.name.hint')"
          :error="say(nameError)"
          @update:model-value="onInput"
        />
      </div>
      <div class="min-w-0 flex-[1_1_240px]">
        <BaseInput
          id="profile-email"
          :model-value="user.email"
          type="email"
          :label="t('settings.profile.email')"
          :hint="t('settings.profile.emailHint')"
          autocomplete="off"
          readonly
        />
      </div>
    </div>
    <div class="flex justify-end border-t border-line pt-3.5">
      <BaseButton type="submit" :loading="saving" :disabled="!changed">
        {{ t('profile.name.save') }}
      </BaseButton>
    </div>
  </form>
</template>
