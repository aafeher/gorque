<script setup>
  // Top bar for signed-out pages, and for signed-in pages on small screens, where the
  // pages themselves are in the tab bar at the bottom and this bar keeps the theme switch
  // and the account menu.
  import BaseButton from '../ui/BaseButton.vue';
  import AccountMenu from './AccountMenu.vue';
  import ThemeMenu from './ThemeMenu.vue';

  defineProps({
    signedIn: { type: Boolean, default: false },
    user: { type: Object, default: null },
  });
  defineEmits(['logout']);
</script>

<template>
  <header class="flex h-14 items-center gap-2 border-b border-line bg-rail px-4">
    <!-- custom: the logo never gets aria-current, only the Dashboard tab does -->
    <router-link v-slot="{ href, navigate }" to="/" custom>
      <a
        :href="href"
        class="flex items-center gap-2 text-fg"
        aria-label="gorque home"
        @click="navigate"
      >
        <span
          class="flex h-8 w-8 items-center justify-center rounded bg-accent text-base font-bold text-accent-fg"
          aria-hidden="true"
          >g</span
        >
        <span class="text-base font-semibold">gorque</span>
      </a>
    </router-link>
    <div class="flex-1" />
    <ThemeMenu placement="down" />
    <AccountMenu v-if="signedIn" :user="user" placement="down" @logout="$emit('logout')" />
    <template v-else>
      <BaseButton variant="ghost" size="sm" to="/login">Sign in</BaseButton>
      <BaseButton size="sm" to="/register">Create account</BaseButton>
    </template>
  </header>
</template>
