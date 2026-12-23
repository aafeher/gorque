<script setup>
  // Search box and the routes grouped by day. Keyboard: "/" focuses the search; in the
  // search, Down goes to the first result, Enter opens it, Escape clears; in the list the
  // arrow keys, Home and End move, Enter or Space opens. The list is one Tab stop.
  // Each row (RouteRow, 8.2): the times and the distance; under them the duration, the
  // average speed and the route's speed over time, all drawn against the vehicle's fastest
  // stretch.
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { Search, X } from '@lucide/vue';
  import BaseButton from '../ui/BaseButton.vue';
  import RouteRow from './RouteRow.vue';
  import { filterRoutes, groupByDay, routeFigures, sparklineTop } from './routeFormat';

  const props = defineProps({
    routes: { type: Array, required: true },
    selectedId: { type: String, default: null },
    // The routes' figures by id (GET /session/stats) and how getting them goes: loading,
    // ready or error. Without them a row shows its times and duration.
    stats: { type: Object, default: null },
    statsState: { type: String, default: 'ready' },
  });
  const emit = defineEmits(['select', 'retry-stats']);
  const { t } = useI18n();

  const query = ref('');
  const searchInput = ref(null);
  const list = ref(null);

  const matches = computed(() => filterRoutes(props.routes, query.value));
  const groups = computed(() => groupByDay(matches.value));
  const top = computed(() => sparklineTop(props.stats));
  const figures = computed(() => {
    const byId = {};
    for (const route of props.routes) {
      byId[route.id] = routeFigures(route, props.stats?.[route.id], top.value);
    }
    return byId;
  });
  const countText = computed(() =>
    query.value.trim()
      ? t('route.list.countOf', { shown: matches.value.length, total: props.routes.length })
      : t('route.list.total', { total: props.routes.length })
  );
  // The one row that Tab lands on: the selected route if it is shown, else the first.
  const tabStopId = computed(() =>
    matches.value.some((r) => r.id === props.selectedId) ? props.selectedId : matches.value[0]?.id
  );

  const rows = () => [...(list.value?.querySelectorAll('[data-route-id]') || [])];

  // The selected route is kept in the list's view: on opening a link, and when it is chosen
  // from outside the list (the header's earlier/later buttons, Back). Only the list
  // scrolls, never the page.
  // In the next frame, before the browser lays the page out: measuring at once, while the
  // page is being built, would make it lay the page out midway.
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  watch(
    () => props.selectedId,
    async (id) => {
      await nextTick();
      await nextFrame();
      if (id !== props.selectedId) return;
      const row = id && list.value?.querySelector(`[data-route-id="${CSS.escape(id)}"]`);
      if (!row) return;
      const box = list.value.getBoundingClientRect();
      const r = row.getBoundingClientRect();
      const header = row.closest('[role=group]')?.querySelector('h3')?.offsetHeight || 0;
      if (r.top < box.top + header) list.value.scrollTop -= box.top + header - r.top + 4;
      else if (r.bottom > box.bottom) list.value.scrollTop += r.bottom - box.bottom + 4;
    },
    { immediate: true, flush: 'post' }
  );

  function select(route) {
    emit('select', route);
  }

  function onListKeydown(event) {
    const all = rows();
    const index = all.indexOf(document.activeElement);
    if (index === -1) return;
    const targets = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: all.length - 1 };
    if (!(event.key in targets)) return;
    event.preventDefault();
    all[Math.max(0, Math.min(all.length - 1, targets[event.key]))]?.focus();
  }

  function onSearchKeydown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      rows()[0]?.focus();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (matches.value[0]) select(matches.value[0]);
    } else if (event.key === 'Escape') {
      if (query.value) {
        event.preventDefault();
        query.value = '';
      } else {
        searchInput.value?.blur();
      }
    }
  }

  async function clearSearch() {
    query.value = '';
    await nextTick();
    searchInput.value?.focus();
  }

  // "/" anywhere outside a text field focuses the search.
  function onDocumentKeydown(event) {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    searchInput.value?.focus();
    searchInput.value?.select();
  }
  onMounted(() => document.addEventListener('keydown', onDocumentKeydown));
  onBeforeUnmount(() => document.removeEventListener('keydown', onDocumentKeydown));
</script>

<template>
  <div class="flex min-h-0 flex-col gap-3">
    <div class="relative">
      <Search
        class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle"
        aria-hidden="true"
      />
      <input
        ref="searchInput"
        v-model="query"
        type="search"
        :aria-label="t('route.list.search')"
        aria-describedby="route-search-help"
        :placeholder="t('route.list.search')"
        class="block h-10 w-full appearance-none rounded border border-line-control bg-surface pl-9 pr-9 text-sm text-fg placeholder:text-faint focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent [&::-webkit-search-cancel-button]:hidden"
        @keydown="onSearchKeydown"
      />
      <kbd
        v-if="!query"
        class="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-sm border border-line-strong px-1.5 font-mono text-[11px] text-subtle md:block"
        aria-hidden="true"
        >/</kbd
      >
      <button
        v-else
        type="button"
        class="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-subtle hover:text-fg"
        :aria-label="t('route.list.clear')"
        @click="clearSearch"
      >
        <X class="h-4 w-4" aria-hidden="true" />
      </button>
      <p id="route-search-help" class="sr-only">
        {{ t('route.list.searchHelp') }}
      </p>
    </div>

    <div class="flex items-baseline justify-between px-1">
      <h2 class="text-sm font-semibold text-fg">{{ t('route.list.title') }}</h2>
      <span class="font-mono text-xs text-subtle" aria-live="polite">{{ countText }}</span>
    </div>
    <p
      v-if="statsState === 'error'"
      data-stats-state="error"
      role="status"
      class="-mt-1 flex items-center justify-between gap-2 px-1 text-xs text-subtle"
    >
      {{ t('route.list.statsFailed') }}
      <BaseButton variant="ghost" size="sm" class="-my-1" @click="emit('retry-stats')">
        {{ t('common.tryAgain') }}
      </BaseButton>
    </p>

    <div ref="list" class="-mx-1 min-h-0 flex-1 overflow-y-auto px-1" @keydown="onListKeydown">
      <div
        v-for="group in groups"
        :key="group.day"
        role="group"
        :aria-labelledby="`route-day-${group.day}`"
        class="mb-3 last:mb-0"
      >
        <h3
          :id="`route-day-${group.day}`"
          class="px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle"
        >
          {{ group.label }}
        </h3>
        <ul class="space-y-0.5">
          <li v-for="route in group.routes" :key="route.id">
            <RouteRow
              :route="route"
              :figures="figures[route.id]"
              :selected="route.id === selectedId"
              :loading="statsState === 'loading'"
              :tabindex="route.id === tabStopId ? 0 : -1"
              @click="select(route)"
            />
          </li>
        </ul>
      </div>

      <div v-if="!matches.length" class="px-3 py-6 text-center text-sm text-muted">
        <p>{{ t('route.list.noMatch', { query: query.trim() }) }}</p>
        <BaseButton variant="ghost" size="sm" class="mt-2" @click="clearSearch">
          {{ t('route.list.clear') }}
        </BaseButton>
      </div>
    </div>
  </div>
</template>
