<script setup>
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { Check, LogOut, SlidersVertical } from '@lucide/vue';
  import { LOCALES, locale, setLocale } from '@/i18n/locale';
  import BaseMenu from '../ui/BaseMenu.vue';
  import { initialsOf } from './initials';

  const props = defineProps({
    user: { type: Object, default: null },
    // Where the menu opens: next to the rail (right; 22 px clears the rail edge by 8 px)
    // or under the mobile top bar (down).
    placement: { type: String, default: 'right', validator: (v) => ['right', 'down'].includes(v) },
  });
  const emit = defineEmits(['logout']);

  const year = new Date().getFullYear();

  const initials = computed(() => initialsOf(props.user));
  const { t } = useI18n();

  // The language, here as well as on the settings page (as the theme is in the rail too);
  // the menu closes, as the theme's does.
  function chooseLanguage(code, close) {
    setLocale(code);
    close({ focusTrigger: true });
  }

  function signOut(close) {
    close();
    emit('logout');
  }
</script>

<template>
  <BaseMenu
    :label="t('account.label')"
    initial-focus="first"
    :placement="placement"
    :panel-class="placement === 'right' ? 'w-64 ml-[22px]' : 'w-64'"
  >
    <template #trigger="{ attrs }">
      <button
        v-bind="attrs"
        type="button"
        class="flex h-9 w-9 items-center justify-center rounded-full border border-line-strong bg-raised text-xs font-semibold text-fg-secondary transition-colors hover:text-fg"
        :aria-label="t('account.label')"
      >
        {{ initials }}
      </button>
    </template>

    <template #default="{ close }">
      <div class="border-b border-line px-3 py-2">
        <p v-if="user?.name" class="truncate text-sm font-medium text-fg">{{ user.name }}</p>
        <p class="truncate text-sm text-subtle">{{ user?.email || '…' }}</p>
      </div>
      <div class="border-b border-line py-1">
        <router-link
          to="/settings"
          role="menuitem"
          class="flex items-center gap-2 px-3 py-2 text-sm text-fg-secondary hover:bg-raised hover:text-fg focus:bg-raised focus:text-fg focus:outline-none"
          @click="close()"
        >
          <SlidersVertical class="h-4 w-4" aria-hidden="true" />
          {{ t('account.settings') }}
        </router-link>
      </div>
      <div class="border-b border-line py-1">
        <p class="px-3 pb-1 pt-1.5 text-xs font-medium text-subtle" aria-hidden="true">
          {{ t('language.label') }}
        </p>
        <button
          v-for="code in LOCALES"
          :key="code"
          type="button"
          role="menuitemradio"
          :lang="code"
          :aria-checked="locale === code"
          :data-locale="code"
          class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-raised hover:text-fg focus:bg-raised focus:text-fg focus:outline-none"
          :class="locale === code ? 'text-fg' : 'text-fg-secondary'"
          @click="chooseLanguage(code, close)"
        >
          <span class="flex-1">{{ t(`language.${code}`) }}</span>
          <Check v-if="locale === code" class="h-4 w-4 text-accent" aria-hidden="true" />
        </button>
      </div>
      <div class="py-1">
        <button
          type="button"
          role="menuitem"
          class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-fg-secondary hover:bg-raised hover:text-danger focus:bg-raised focus:text-danger focus:outline-none"
          @click="signOut(close)"
        >
          <LogOut class="h-4 w-4" aria-hidden="true" />
          {{ t('account.signOut') }}
        </button>
      </div>
      <p class="border-t border-line px-3 py-2 text-xs text-subtle">
        gorque v0.1.0 · &copy; {{ year }} Ákos Fehér ·
        <a
          href="https://github.com/aafeher/gorque"
          class="text-accent hover:text-accent-hover"
          target="_blank"
          rel="noopener noreferrer"
          >GitHub</a
        >
        ·
        <a
          href="https://opensource.org/licenses/MIT"
          class="text-accent hover:text-accent-hover"
          target="_blank"
          rel="noopener noreferrer"
          >MIT</a
        >
      </p>
    </template>
  </BaseMenu>
</template>
