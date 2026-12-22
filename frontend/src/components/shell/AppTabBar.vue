<script setup>
  // Mobile navigation (R11): a tab bar that stays at the bottom of the screen while the
  // page scrolls. Icons with short labels, the current page in the accent colour.
  import { useI18n } from 'vue-i18n';
  import { navItems } from './navigation';

  const { t } = useI18n();
</script>

<template>
  <nav
    :aria-label="t('nav.main')"
    class="sticky bottom-0 z-40 flex border-t border-line bg-rail px-1 pb-2"
  >
    <router-link
      v-for="item in navItems"
      :key="item.to"
      v-slot="{ href, navigate, isActive }"
      :to="item.to"
      custom
    >
      <a
        :href="href"
        :aria-current="isActive ? 'page' : undefined"
        class="flex h-14 flex-1 flex-col items-center justify-center gap-[3px] rounded text-[11px] transition-colors focus-visible:outline-offset-0"
        :class="isActive ? 'font-semibold text-accent' : 'font-medium text-subtle hover:text-fg'"
        @click="navigate"
      >
        <component :is="item.icon" class="h-5 w-5" aria-hidden="true" />
        {{ t(item.label) }}
      </a>
    </router-link>
  </nav>
</template>
