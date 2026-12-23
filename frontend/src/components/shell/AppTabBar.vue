<script setup>
  // Mobile navigation (R11): a tab bar that stays at the bottom of the screen while the
  // page scrolls. Icons with short labels, the current page in the accent colour.
  // Each tab keeps its place (10.4): another tab's button goes back to where that tab was
  // left, scrolled as it was. The current tab's button goes up a level: from a route or a
  // vehicle back to its list, then to the top of the page. With a modifier key a button is
  // a plain link (a new tab, say).
  import { useI18n } from 'vue-i18n';
  import { useRoute, useRouter } from 'vue-router';
  import { useBackToList } from '@/composables/useBackToList';
  import { navItems } from './navigation';
  import { placeOf, tabOf, wantScroll } from './tabMemory';

  const { t } = useI18n();
  const route = useRoute();
  const router = useRouter();
  // The level under each tab's list: the URL parameter of an item opened from it.
  const backTo = { '/': useBackToList('route'), '/vehicles': useBackToList('vehicle') };
  const item = { '/': 'route', '/vehicles': 'vehicle' };

  function toTop() {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
  }

  function open(tab, event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    if (tabOf(route.path) === tab.to) {
      if (route.query[item[tab.to]]) return backTo[tab.to]();
      if (route.hash) router.replace({ query: route.query, hash: '' });
      return toTop();
    }
    const place = placeOf(tab.to);
    if (!place) return router.push(tab.to);
    wantScroll(place.fullPath, place.top);
    router.push(place.fullPath);
  }
</script>

<template>
  <nav
    :aria-label="t('nav.main')"
    class="sticky bottom-0 z-40 flex border-t border-line bg-rail px-1 pb-2"
  >
    <router-link
      v-for="tab in navItems"
      :key="tab.to"
      v-slot="{ href, isActive }"
      :to="tab.to"
      custom
    >
      <a
        :href="href"
        :aria-current="isActive ? 'page' : undefined"
        :data-tab="tab.to"
        class="flex h-14 flex-1 flex-col items-center justify-center gap-[3px] rounded text-[11px] transition-colors focus-visible:outline-offset-0"
        :class="isActive ? 'font-semibold text-accent' : 'font-medium text-subtle hover:text-fg'"
        @click="open(tab, $event)"
      >
        <component :is="tab.icon" class="h-5 w-5" aria-hidden="true" />
        {{ t(tab.tab || tab.label) }}
      </a>
    </router-link>
  </nav>
</template>
