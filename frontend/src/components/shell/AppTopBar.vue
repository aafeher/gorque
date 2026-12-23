<script setup>
  // Top bar for signed-out pages, and for signed-in pages on small screens, where the
  // pages themselves are in the tab bar at the bottom and this bar keeps the theme switch
  // and the account menu.
  import { useI18n } from 'vue-i18n';
  import { Search } from '@lucide/vue';
  import { PALETTE_KEYS, useCommandPalette } from '@/composables/useCommandPalette';
  import BaseButton from '../ui/BaseButton.vue';
  import AccountMenu from './AccountMenu.vue';
  import ThemeMenu from './ThemeMenu.vue';

  defineProps({
    signedIn: { type: Boolean, default: false },
    user: { type: Object, default: null },
  });
  defineEmits(['logout']);

  const { t } = useI18n();
  const palette = useCommandPalette();
</script>

<template>
  <header class="flex h-14 items-center gap-2 border-b border-line bg-rail px-4">
    <!-- custom: the logo never gets aria-current, only the Dashboard tab does -->
    <router-link v-slot="{ href, navigate }" to="/" custom>
      <a
        :href="href"
        class="flex items-center gap-2 text-fg"
        :aria-label="t('nav.home')"
        @click="navigate"
      >
        <!-- The letter comes from CSS, so the link's visible text is its name's start. -->
        <span
          class="flex h-8 w-8 items-center justify-center rounded bg-accent text-base font-bold text-accent-fg before:content-['g']"
          aria-hidden="true"
        ></span>
        <span class="text-base font-semibold">gorque</span>
      </a>
    </router-link>
    <div class="flex-1" />
    <button
      v-if="signedIn"
      type="button"
      class="flex h-9 w-9 items-center justify-center rounded text-subtle transition-colors hover:bg-raised hover:text-fg"
      :aria-label="t('nav.jumpTo')"
      :title="t('nav.jumpTo')"
      aria-haspopup="dialog"
      :aria-keyshortcuts="PALETTE_KEYS"
      @click="palette.show()"
    >
      <Search class="h-5 w-5" aria-hidden="true" />
    </button>
    <ThemeMenu placement="down" />
    <AccountMenu v-if="signedIn" :user="user" placement="down" @logout="$emit('logout')" />
    <template v-else>
      <BaseButton variant="ghost" size="sm" to="/login">{{ t('nav.signIn') }}</BaseButton>
      <BaseButton size="sm" to="/register">{{ t('nav.createAccount') }}</BaseButton>
    </template>
  </header>
</template>
