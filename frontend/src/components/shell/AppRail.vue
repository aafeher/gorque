<script setup>
  // Desktop navigation: a 64 px icon rail (R4). Vehicles and Compare join it when those pages exist.
  import { LayoutDashboard, Moon, Sun, UserRound } from '@lucide/vue';
  import { useTheme } from '@/composables/useTheme';
  import AccountMenu from './AccountMenu.vue';
  import RailItem from './RailItem.vue';

  defineProps({ user: { type: Object, default: null } });
  defineEmits(['logout']);

  const { isDark, toggle } = useTheme();
</script>

<template>
  <nav
    aria-label="Main"
    class="sticky top-0 flex h-screen w-16 shrink-0 flex-col items-center gap-1.5 border-r border-line bg-rail py-3.5"
  >
    <router-link
      to="/"
      aria-label="gorque home"
      class="mb-3 mt-1 flex h-9 w-9 items-center justify-center rounded bg-accent text-lg font-bold text-accent-fg"
    >
      g
    </router-link>
    <RailItem to="/" :icon="LayoutDashboard" label="Dashboard" />
    <RailItem to="/profile" :icon="UserRound" label="Profile" />
    <div class="flex-1" />
    <RailItem
      :icon="isDark ? Sun : Moon"
      :label="isDark ? 'Switch to light theme' : 'Switch to dark theme'"
      @click="toggle"
    />
    <div class="m-1">
      <AccountMenu :user="user" placement="right" @logout="$emit('logout')" />
    </div>
  </nav>
</template>
