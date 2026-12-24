<script setup>
  // Where the route list will be (R13, first run): the search and the heading as they will
  // look, a few dashed rows fading out, and a line on what comes here.
  import { useI18n } from 'vue-i18n';
  import { Search } from '@lucide/vue';

  defineProps({
    text: { type: String, required: true },
  });
  const { t } = useI18n();
</script>

<template>
  <div class="flex flex-col gap-3" data-routes-placeholder>
    <div class="relative">
      <Search
        class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle"
        aria-hidden="true"
      />
      <input
        type="search"
        disabled
        :aria-label="t('route.list.search')"
        :placeholder="t('route.list.search')"
        class="block h-10 w-full appearance-none rounded border border-line bg-surface pl-9 pr-3 text-sm placeholder:text-faint disabled:cursor-not-allowed"
      />
    </div>
    <div class="flex items-baseline justify-between px-1">
      <h2 class="text-sm font-semibold text-fg">{{ t('route.list.title') }}</h2>
      <span class="font-mono text-xs text-subtle">{{ t('route.list.total', { total: 0 }) }}</span>
    </div>
    <div
      v-for="(fade, n) in ['opacity-90', 'opacity-60', 'opacity-35']"
      :key="n"
      aria-hidden="true"
      class="h-[50px] rounded border border-dashed border-line"
      :class="fade"
    />
    <p class="px-1 text-[13px] text-subtle">{{ text }}</p>
  </div>
</template>
