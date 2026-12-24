<script setup>
  // The settings page (10.2, R15): profile, password, preferences and the Torque upload
  // settings on one page. Beside them an index of the sections that stays in view and marks
  // the one being read, with Sign out under it. On a phone the index is a row of links at
  // the top, and Sign out comes last. A link can open a section (/settings#torque).
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
  import { storeToRefs } from 'pinia';
  import { useI18n } from 'vue-i18n';
  import { useRoute, useRouter } from 'vue-router';
  import { CircleAlert, LogOut } from '@lucide/vue';
  import { describeError } from '@/api/errors';
  import { useAccountStore } from '@/stores/accountStore';
  import { appVersion } from '@/version';
  import BaseButton from './ui/BaseButton.vue';
  import BaseEmptyState from './ui/BaseEmptyState.vue';
  import BaseSkeleton from './ui/BaseSkeleton.vue';
  import FormSkeleton from './settings/FormSkeleton.vue';
  import PasswordForm from './settings/PasswordForm.vue';
  import PreferencesForm from './settings/PreferencesForm.vue';
  import ProfileForm from './settings/ProfileForm.vue';
  import SettingsSection from './settings/SettingsSection.vue';
  import TorqueUpload from './settings/TorqueUpload.vue';

  // The app hands every page the token; this one doesn't need it, but it is a prop rather
  // than an attribute on the page.
  defineProps({ token: { type: String, default: null } });
  const emit = defineEmits(['logout']);
  const { t } = useI18n();
  const route = useRoute();
  const router = useRouter();

  const account = useAccountStore();
  const { user, state } = storeToRefs(account);
  // What the menu already knows shows at once; the page asks again for the latest.
  onMounted(() => account.load());
  const failed = computed(() => !user.value && state.value === 'error');
  const loadError = computed(() => describeError(account.error)?.message || '');

  // Without the account (it failed) only the preferences are there.
  const sections = computed(() =>
    [
      !failed.value && { id: 'profile', label: t('settings.profile.title') },
      !failed.value && { id: 'password', label: t('settings.password.title') },
      { id: 'preferences', label: t('settings.preferences.title') },
      !failed.value && { id: 'torque', label: t('settings.torque.title') },
    ].filter(Boolean)
  );

  // The section being read: the last one whose top has passed the upper part of the
  // window; the last one once the page is scrolled to its end. Again when the page grows
  // (the account came). A section picked in the index stays marked, even when the page
  // can't scroll it to the top, until the reader scrolls or types on.
  const active = ref('profile');
  let pinned = false;
  let frame = 0;
  function track() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (pinned) return;
      const all = sections.value.map((s) => document.getElementById(s.id)).filter(Boolean);
      if (!all.length) return;
      const page = document.documentElement;
      const end =
        window.scrollY > 0 && window.innerHeight + window.scrollY >= page.scrollHeight - 2;
      let current = all[0];
      for (const el of all) if (el.getBoundingClientRect().top <= 120) current = el;
      active.value = (end ? all[all.length - 1] : current).id;
    });
  }
  function release() {
    pinned = false;
    track();
  }
  const grown = new ResizeObserver(track);
  const own = ['wheel', 'touchmove', 'keydown'];
  onMounted(() => {
    window.addEventListener('scroll', track, { passive: true });
    window.addEventListener('resize', track, { passive: true });
    for (const name of own) window.addEventListener(name, release, { passive: true });
    grown.observe(document.body);
  });
  onBeforeUnmount(() => {
    window.removeEventListener('scroll', track);
    window.removeEventListener('resize', track);
    for (const name of own) window.removeEventListener(name, release);
    grown.disconnect();
    cancelAnimationFrame(frame);
  });
  watch(sections, () => nextTick(track));

  // To a section: there, its heading focused (keyboard and screen readers go on from it),
  // the address naming it without a new history entry.
  function show(id, { smooth = true } = {}) {
    const section = document.getElementById(id);
    if (!section) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    section.scrollIntoView({ behavior: smooth && !still ? 'smooth' : 'auto', block: 'start' });
    document.getElementById(`${id}-title`)?.focus({ preventScroll: true });
    active.value = id;
    pinned = true;
  }
  function jump(id) {
    show(id);
    if (route.hash !== `#${id}`) router.replace({ hash: `#${id}` });
  }
  // A link to a section: once the account is there (the sections above have their height).
  let opened = false;
  watch(
    [user, failed],
    async () => {
      const id = route.hash.slice(1);
      if (opened || !id || (!user.value && !failed.value)) return;
      opened = true;
      await nextTick();
      show(id, { smooth: false });
    },
    { immediate: true }
  );
</script>

<template>
  <main
    id="main"
    class="flex w-full max-w-[1100px] flex-col gap-4 px-4 pb-12 pt-5 focus:outline-none sm:px-6 lg:flex-row lg:gap-8 lg:px-8"
  >
    <!-- The heading and the index: a column that stays in view on wide screens -->
    <div class="flex flex-col gap-4 lg:sticky lg:top-5 lg:w-[200px] lg:flex-none lg:self-start">
      <div>
        <p class="text-xs text-muted">{{ t('settings.kicker') }}</p>
        <h1 class="mt-1 text-[22px] font-semibold tracking-tight text-fg">
          {{ t('settings.title') }}
        </h1>
      </div>
      <nav :aria-label="t('settings.sections')">
        <ul class="-mx-1 flex gap-1 overflow-x-auto px-1 lg:mx-0 lg:flex-col lg:gap-0.5 lg:px-0">
          <li v-for="section in sections" :key="section.id" class="flex-none">
            <a
              :href="`#${section.id}`"
              :aria-current="active === section.id ? 'true' : undefined"
              :data-section-link="section.id"
              class="block whitespace-nowrap rounded px-3 py-2 text-sm transition-colors lg:border-l-2"
              :class="
                active === section.id
                  ? 'bg-raised text-fg lg:border-accent'
                  : 'text-fg-secondary hover:bg-raised hover:text-fg lg:border-transparent'
              "
              @click.prevent="jump(section.id)"
            >
              {{ section.label }}
            </a>
          </li>
        </ul>
      </nav>
      <BaseButton
        variant="secondary"
        :icon="LogOut"
        class="hidden lg:inline-flex"
        data-sign-out
        @click="emit('logout')"
      >
        {{ t('account.signOut') }}
      </BaseButton>
      <p
        v-if="appVersion"
        class="hidden px-1 font-mono text-xs text-muted lg:block"
        data-app-version
      >
        {{ t('settings.version', { version: appVersion }) }}
      </p>
    </div>

    <div class="flex min-w-0 max-w-[820px] flex-1 flex-col gap-4">
      <BaseEmptyState
        v-if="failed"
        data-profile-state="error"
        role="alert"
        tone="danger"
        :icon="CircleAlert"
        :title="t('profile.loadFailed')"
        :description="loadError"
        class="rounded-lg border border-line bg-surface"
      >
        <BaseButton variant="secondary" size="sm" @click="account.load()">
          {{ t('common.tryAgain') }}
        </BaseButton>
      </BaseEmptyState>

      <template v-else>
        <SettingsSection
          id="profile"
          :title="t('settings.profile.title')"
          :lead="t('settings.profile.lead')"
        >
          <ProfileForm v-if="user" :user="user" />
          <!-- name (a hint line) and email (two) -->
          <div v-else data-profile-state="loading">
            <p class="sr-only" role="status">{{ t('profile.loading') }}</p>
            <FormSkeleton :rows="[[1, 2]]" />
          </div>
        </SettingsSection>

        <SettingsSection
          id="password"
          :title="t('settings.password.title')"
          :lead="t('profile.password.lead')"
        >
          <PasswordForm v-if="user" :email="user.email" />
          <!-- the current one, then the new one (a hint line) and its repeat -->
          <FormSkeleton
            v-else
            :rows="[
              [0, null],
              [1, 0],
            ]"
          />
        </SettingsSection>
      </template>

      <SettingsSection
        id="preferences"
        :title="t('settings.preferences.title')"
        :lead="t('settings.preferences.lead')"
      >
        <PreferencesForm />
      </SettingsSection>

      <SettingsSection
        v-if="!failed"
        id="torque"
        :title="t('settings.torque.title')"
        :lead="t('settings.torque.lead')"
      >
        <TorqueUpload v-if="user" :email="user.email" />
        <BaseSkeleton v-else class="h-[42px] w-full" />
      </SettingsSection>

      <BaseButton
        variant="secondary"
        :icon="LogOut"
        class="self-start lg:hidden"
        data-sign-out
        @click="emit('logout')"
      >
        {{ t('account.signOut') }}
      </BaseButton>
      <p v-if="appVersion" class="font-mono text-xs text-muted lg:hidden" data-app-version>
        {{ t('settings.version', { version: appVersion }) }}
      </p>
    </div>
  </main>
</template>
