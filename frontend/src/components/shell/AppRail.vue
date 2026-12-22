<script setup>
  // Desktop navigation: a 64 px icon rail (R4).
  import { useI18n } from 'vue-i18n';
  import { Search } from '@lucide/vue';
  import {
    PALETTE_KEYS,
    PALETTE_SHORTCUT,
    useCommandPalette,
  } from '@/composables/useCommandPalette';
  import AccountMenu from './AccountMenu.vue';
  import RailItem from './RailItem.vue';
  import ThemeMenu from './ThemeMenu.vue';
  import { navItems } from './navigation';

  defineProps({ user: { type: Object, default: null } });
  defineEmits(['logout']);

  const { t } = useI18n();
  const palette = useCommandPalette();
</script>

<template>
  <!-- z-40: its menus and tooltips open over the route list column (sticky too, later in the
       page, so on top otherwise); under the full-screen map, toasts and the palette. -->
  <nav
    :aria-label="t('nav.main')"
    class="sticky top-0 z-40 flex h-screen w-16 shrink-0 flex-col items-center gap-1.5 border-r border-line bg-rail py-3.5"
  >
    <!-- custom: the logo never gets aria-current, only the Dashboard item does -->
    <router-link v-slot="{ href, navigate }" to="/" custom>
      <a
        :href="href"
        :aria-label="t('nav.home')"
        class="mb-3 mt-1 flex h-9 w-9 items-center justify-center rounded bg-accent text-lg font-bold text-accent-fg"
        @click="navigate"
      >
        g
      </a>
    </router-link>
    <RailItem
      :icon="Search"
      :label="t('nav.jumpTo')"
      :shortcut="PALETTE_SHORTCUT"
      :aria-keyshortcuts="PALETTE_KEYS"
      aria-haspopup="dialog"
      @click="palette.show()"
    />
    <RailItem
      v-for="item in navItems"
      :key="item.to"
      :to="item.to"
      :icon="item.icon"
      :label="t(item.label)"
    />
    <div class="flex-1" />
    <ThemeMenu placement="right" />
    <div class="m-1">
      <AccountMenu :user="user" placement="right" @logout="$emit('logout')" />
    </div>
  </nav>
</template>
