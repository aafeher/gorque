<script setup>
  // The profile (7.4): the account, its name and password, and signing out, on the shared
  // components. A saved change says so in a toast; what went wrong stays by the form, at
  // the field it is about where there is one.
  import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
  import { storeToRefs } from 'pinia';
  import { useI18n } from 'vue-i18n';
  import { CircleAlert, LogOut } from '@lucide/vue';
  import { api } from '@/api/client';
  import { describeError } from '@/api/errors';
  import { useAccountStore } from '@/stores/accountStore';
  import { useToastStore } from '@/stores/toastStore';
  import { say } from '@/i18n';
  import { PASSWORD_MIN } from './auth/authForm';
  import { checkName, checkPasswordChange, describeProfileError } from './profile/profileForm';
  import { initialsOf } from './shell/initials';
  import BaseAlert from './ui/BaseAlert.vue';
  import BaseButton from './ui/BaseButton.vue';
  import BaseCard from './ui/BaseCard.vue';
  import BaseEmptyState from './ui/BaseEmptyState.vue';
  import BaseInput from './ui/BaseInput.vue';
  import BasePasswordInput from './ui/BasePasswordInput.vue';
  import BaseSkeleton from './ui/BaseSkeleton.vue';

  // The app hands every page the token; this one doesn't need it, but it is a prop rather
  // than an attribute on the page.
  defineProps({ token: { type: String, default: null } });
  const emit = defineEmits(['logout']);
  const { t } = useI18n();

  const account = useAccountStore();
  const { user, state } = storeToRefs(account);
  const toasts = useToastStore();

  // What the menu already knows shows at once; the page asks again for the latest.
  onMounted(() => account.load());
  const failed = computed(() => !user.value && state.value === 'error');
  const loadError = computed(() => describeError(account.error)?.message || '');

  async function focusField(id) {
    await nextTick();
    document.getElementById(id)?.focus();
  }

  // Name. The field follows the saved name until it is edited. Errors are messages (say).
  const name = ref('');
  const nameError = ref('');
  const nameFormError = ref('');
  const savingName = ref(false);
  const savedName = computed(() => user.value?.name || '');
  const nameChanged = computed(() => name.value.trim() !== savedName.value);
  let nameEdited = false;
  watch(
    savedName,
    (saved) => {
      if (!nameEdited) name.value = saved;
    },
    { immediate: true }
  );

  function onNameInput() {
    nameEdited = true;
    nameError.value = '';
    nameFormError.value = '';
  }

  async function saveName() {
    if (savingName.value) return;
    nameFormError.value = '';
    const next = name.value.trim();
    nameError.value = checkName(next);
    if (nameError.value) return focusField('profile-name');
    if (next === savedName.value) return;
    savingName.value = true;
    try {
      await account.rename(next);
      name.value = next;
      nameEdited = false;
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
        focusField('profile-name');
      } else {
        nameFormError.value = message;
      }
    } finally {
      savingName.value = false;
    }
  }

  // Password
  const fieldIds = {
    current: 'profile-current-password',
    next: 'profile-new-password',
    confirm: 'profile-confirm-password',
  };
  const password = reactive({ current: '', next: '', confirm: '' });
  const passwordErrors = reactive({ current: '', next: '', confirm: '' });
  const passwordFormError = ref('');
  const savingPassword = ref(false);

  function onPasswordInput(field) {
    passwordErrors[field] = '';
    passwordFormError.value = '';
  }

  async function changePassword() {
    if (savingPassword.value) return;
    passwordFormError.value = '';
    Object.assign(passwordErrors, checkPasswordChange(password));
    const first = Object.keys(fieldIds).find((field) => passwordErrors[field]);
    if (first) return focusField(fieldIds[first]);
    savingPassword.value = true;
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
      if (field in passwordErrors) {
        passwordErrors[field] = message;
        focusField(fieldIds[field]);
      } else {
        passwordFormError.value = message;
      }
    } finally {
      savingPassword.value = false;
    }
  }

  const sectionClass = 'grid gap-3 py-6 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-8';
</script>

<template>
  <main
    id="main"
    class="mx-auto w-full max-w-4xl px-4 pb-12 pt-6 focus:outline-none sm:px-6 lg:pt-8"
  >
    <header class="pb-2">
      <h1 class="text-xl font-semibold tracking-tight text-fg">{{ t('page.profile') }}</h1>
      <p class="mt-1 text-sm text-muted">{{ t('profile.lead') }}</p>
    </header>

    <BaseEmptyState
      v-if="failed"
      data-profile-state="error"
      role="alert"
      tone="danger"
      :icon="CircleAlert"
      :title="t('profile.loadFailed')"
      :description="loadError"
      class="mt-6 rounded-lg border border-line bg-surface"
    >
      <BaseButton variant="secondary" size="sm" @click="account.load()">{{
        t('common.tryAgain')
      }}</BaseButton>
    </BaseEmptyState>

    <!-- Loading: the sections' frames, with placeholders where the values go -->
    <div v-else-if="!user" data-profile-state="loading">
      <p class="sr-only" role="status">{{ t('profile.loading') }}</p>
      <div
        v-for="n in 3"
        :key="n"
        :class="[sectionClass, n > 1 && 'border-t border-line']"
        aria-hidden="true"
      >
        <div class="space-y-2">
          <BaseSkeleton class="h-4 w-24" />
          <BaseSkeleton class="h-3 w-40" />
        </div>
        <div class="space-y-3 rounded-lg border border-line bg-surface p-4 shadow-sm">
          <BaseSkeleton class="h-4 w-1/3" />
          <BaseSkeleton class="h-10 w-full" />
        </div>
      </div>
    </div>

    <div v-else class="divide-y divide-line">
      <section :class="sectionClass" aria-labelledby="profile-account">
        <div>
          <h2 id="profile-account" class="text-sm font-semibold text-fg">
            {{ t('profile.account.title') }}
          </h2>
          <p class="mt-1 text-sm text-muted">{{ t('profile.account.lead') }}</p>
        </div>
        <BaseCard>
          <div class="flex items-center gap-3">
            <span
              class="flex h-11 w-11 flex-none items-center justify-center rounded-full border border-line-strong bg-raised text-sm font-semibold text-fg-secondary"
              aria-hidden="true"
            >
              {{ initialsOf(user) }}
            </span>
            <div class="min-w-0">
              <p
                data-profile-name
                class="truncate font-medium"
                :class="user.name ? 'text-fg' : 'text-muted'"
              >
                {{ user.name || t('profile.account.noName') }}
              </p>
              <p class="truncate text-sm text-muted">{{ user.email }}</p>
            </div>
          </div>
          <dl
            class="mt-4 grid gap-x-6 gap-y-3 border-t border-line pt-4 text-sm sm:grid-cols-[8rem_minmax(0,1fr)]"
          >
            <dt class="text-muted">{{ t('profile.account.email') }}</dt>
            <dd class="min-w-0">
              <span class="break-all text-fg">{{ user.email }}</span>
              <p class="mt-0.5 text-xs text-subtle">{{ t('profile.account.emailHint') }}</p>
            </dd>
            <dt class="text-muted">{{ t('profile.account.id') }}</dt>
            <dd class="select-all font-mono text-fg-secondary">{{ user.id }}</dd>
          </dl>
        </BaseCard>
      </section>

      <section :class="sectionClass" aria-labelledby="profile-name-heading">
        <div>
          <h2 id="profile-name-heading" class="text-sm font-semibold text-fg">
            {{ t('profile.name.title') }}
          </h2>
          <p class="mt-1 text-sm text-muted">{{ t('profile.name.lead') }}</p>
        </div>
        <BaseCard>
          <form class="space-y-4" novalidate @submit.prevent="saveName">
            <BaseAlert v-if="nameFormError" tone="danger">{{ say(nameFormError) }}</BaseAlert>
            <BaseInput
              id="profile-name"
              v-model="name"
              :label="t('profile.name.label')"
              autocomplete="name"
              :hint="t('profile.name.hint')"
              :error="say(nameError)"
              @update:model-value="onNameInput"
            />
            <div class="flex justify-end">
              <BaseButton type="submit" :loading="savingName" :disabled="!nameChanged">
                {{ t('profile.name.save') }}
              </BaseButton>
            </div>
          </form>
        </BaseCard>
      </section>

      <section :class="sectionClass" aria-labelledby="profile-password-heading">
        <div>
          <h2 id="profile-password-heading" class="text-sm font-semibold text-fg">
            {{ t('profile.password.title') }}
          </h2>
          <p class="mt-1 text-sm text-muted">{{ t('profile.password.lead') }}</p>
        </div>
        <BaseCard>
          <form class="space-y-4" novalidate @submit.prevent="changePassword">
            <BaseAlert v-if="passwordFormError" tone="danger">{{
              say(passwordFormError)
            }}</BaseAlert>
            <!-- for password managers: whose password this is -->
            <input
              type="email"
              autocomplete="username"
              :value="user.email"
              hidden
              readonly
              tabindex="-1"
              aria-hidden="true"
            />
            <BasePasswordInput
              :id="fieldIds.current"
              v-model="password.current"
              :label="t('profile.password.current')"
              autocomplete="current-password"
              :error="say(passwordErrors.current)"
              @update:model-value="onPasswordInput('current')"
            />
            <BasePasswordInput
              :id="fieldIds.next"
              v-model="password.next"
              :label="t('profile.password.next')"
              autocomplete="new-password"
              :hint="t('profile.password.hint', { min: PASSWORD_MIN })"
              :error="say(passwordErrors.next)"
              @update:model-value="onPasswordInput('next')"
            />
            <BasePasswordInput
              :id="fieldIds.confirm"
              v-model="password.confirm"
              :label="t('profile.password.confirm')"
              autocomplete="new-password"
              :error="say(passwordErrors.confirm)"
              @update:model-value="onPasswordInput('confirm')"
            />
            <div class="flex justify-end">
              <BaseButton type="submit" :loading="savingPassword">{{
                t('profile.password.submit')
              }}</BaseButton>
            </div>
          </form>
        </BaseCard>
      </section>

      <section :class="sectionClass" aria-labelledby="profile-session-heading">
        <div>
          <h2 id="profile-session-heading" class="text-sm font-semibold text-fg">
            {{ t('profile.session.title') }}
          </h2>
          <p class="mt-1 text-sm text-muted">{{ t('profile.session.lead') }}</p>
        </div>
        <BaseCard>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <p class="min-w-0 flex-1 text-sm text-fg-secondary">
              {{ t('profile.session.text') }}
            </p>
            <BaseButton variant="secondary" :icon="LogOut" @click="emit('logout')">
              {{ t('account.signOut') }}
            </BaseButton>
          </div>
        </BaseCard>
      </section>
    </div>
  </main>
</template>
