<script setup>
  // Top bar for signed-out pages, and for signed-in pages on small screens until the
  // mobile tab bar (step 2.2) arrives.
  import { Moon, Sun } from '@lucide/vue';
  import { useTheme } from '@/composables/useTheme';
  import BaseButton from '../ui/BaseButton.vue';
  import AccountMenu from './AccountMenu.vue';

  defineProps({
    signedIn: { type: Boolean, default: false },
    user: { type: Object, default: null },
  });
  defineEmits(['logout']);

  const { isDark, toggle } = useTheme();
</script>

<template>
  <header class="flex h-14 items-center gap-2 border-b border-line bg-rail px-4">
    <router-link to="/" class="flex items-center gap-2 text-fg" aria-label="gorque home">
      <span
        class="flex h-8 w-8 items-center justify-center rounded bg-accent text-base font-bold text-accent-fg"
        aria-hidden="true"
        >g</span
      >
      <span class="text-base font-semibold">gorque</span>
    </router-link>
    <div class="flex-1" />
    <button
      type="button"
      class="flex h-9 w-9 items-center justify-center rounded text-subtle transition-colors hover:bg-raised hover:text-fg"
      :aria-label="isDark ? 'Switch to light theme' : 'Switch to dark theme'"
      :title="isDark ? 'Switch to light theme' : 'Switch to dark theme'"
      @click="toggle"
    >
      <Sun v-if="isDark" class="h-5 w-5" aria-hidden="true" />
      <Moon v-else class="h-5 w-5" aria-hidden="true" />
    </button>
    <AccountMenu v-if="signedIn" :user="user" placement="down" @logout="$emit('logout')" />
    <template v-else>
      <BaseButton variant="ghost" size="sm" to="/login">Login</BaseButton>
      <BaseButton size="sm" to="/register">Sign up</BaseButton>
    </template>
  </header>
</template>
