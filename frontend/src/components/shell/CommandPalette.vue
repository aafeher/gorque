<script setup>
  // The command palette (7.2): Ctrl K or ⌘K anywhere, or the search button of the rail or
  // the top bar. One box to jump to any route, found by day, date or time as in the route
  // list, and to run the app's commands. A modal dialog: the text field is a combobox and
  // the results a listbox. Up and Down move (Page Up and Page Down by eight), Enter runs,
  // Escape or a click outside closes, and the focus goes back where it was.
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { useI18n } from 'vue-i18n';
  import {
    Car,
    Check,
    ChevronLeft,
    Activity,
    ChevronRight,
    ChevronsRight,
    CircleAlert,
    History,
    LayoutDashboard,
    LogOut,
    Monitor,
    Moon,
    Route as RouteIcon,
    Search,
    SlidersVertical,
    Sun,
    X,
  } from '@lucide/vue';
  import { describeError } from '@/api/errors';
  import { useCommandPalette } from '@/composables/useCommandPalette';
  import { useTheme } from '@/composables/useTheme';
  import { useRouteIndexStore } from '@/stores/routeIndexStore';
  import BaseButton from '../ui/BaseButton.vue';
  import BaseProgress from '../ui/BaseProgress.vue';
  import { paletteRoutes, paletteSections } from './paletteItems';

  const emit = defineEmits(['logout']);
  const { t } = useI18n();

  const { open, hide, toggle } = useCommandPalette();
  const index = useRouteIndexStore();
  const { mode, setMode } = useTheme();
  const route = useRoute();
  const router = useRouter();

  const query = ref('');
  const active = ref(0);
  const input = ref(null);
  const list = ref(null);
  let returnFocus = null;

  // What is on show: the vehicle and the route of the dashboard.
  const onDashboard = computed(() => route.path === '/');
  const vehicle = computed(
    () =>
      (onDashboard.value && route.query.vehicle) ||
      index.currentVehicle ||
      index.vehicles?.[0]?.DeviceID ||
      null
  );
  const openRoute = computed(() => (onDashboard.value && route.query.route) || null);
  const routes = computed(() => paletteRoutes(index.vehicles, index.routesOf));
  const vehicleRoutes = computed(() => index.routesOf[vehicle.value] || []);

  const when = (row) => `${row.dayLabel} · ${row.range}`;
  const goToRoute = (vehicleId, routeId) =>
    router.push({ path: '/', query: { vehicle: vehicleId, route: routeId } });

  const themes = [
    { value: 'light', icon: Sun },
    { value: 'dark', icon: Moon },
    { value: 'system', icon: Monitor },
  ];

  const commands = computed(() => {
    const list = [];
    const rows = vehicleRoutes.value;
    const at = rows.findIndex((r) => r.id === openRoute.value);
    // id: also the key of its name (palette.*) and its search words (palette.keywords.*).
    const step = (id, row, icon) =>
      list.push({
        id,
        group: t('palette.group.actions'),
        label: t(`palette.${id}`),
        hint: when(row),
        icon,
        keywords: t(`palette.keywords.${id}`),
        run: () => goToRoute(vehicle.value, row.id),
      });
    if (at >= 0 && rows[at + 1]) step('earlier', rows[at + 1], ChevronLeft);
    if (at > 0) step('later', rows[at - 1], ChevronRight);
    if (rows[0] && at !== 0) step('newest', rows[0], ChevronsRight);

    if ((index.vehicles?.length || 0) > 1) {
      for (const v of index.vehicles) {
        const count = index.routesOf[v.DeviceID]?.length;
        list.push({
          id: `vehicle-${v.DeviceID}`,
          group: t('palette.group.vehicles'),
          label: v.ProfileName || t('common.unnamedVehicle'),
          hint:
            v.DeviceID === vehicle.value
              ? t('palette.onShow')
              : count === undefined
                ? ''
                : t('palette.routes', count),
          icon: Car,
          keywords: t('palette.keywords.vehicle'),
          run: () => router.push({ path: '/', query: { vehicle: v.DeviceID } }),
        });
      }
    }

    const page = (id, to, icon) =>
      list.push({
        id,
        group: t('palette.group.pages'),
        label: t(`nav.${id}`),
        hint: route.path === to ? t('palette.currentPage') : '',
        icon,
        keywords: t(`palette.keywords.${id}`),
        run: () => router.push(to),
      });
    page('dashboard', '/', LayoutDashboard);
    page('vehicles', '/vehicles', Car);
    page('compare', '/compare', Activity);
    page('settings', '/settings', SlidersVertical);

    for (const theme of themes) {
      list.push({
        id: `theme-${theme.value}`,
        group: t('palette.group.theme'),
        label: t(`theme.${theme.value}`),
        spoken: t('theme.current', { mode: t(`theme.${theme.value}`) }),
        checked: mode.value === theme.value,
        icon: theme.icon,
        keywords: t('palette.keywords.theme'),
        run: () => setMode(theme.value),
      });
    }
    list.push({
      id: 'sign-out',
      group: t('palette.group.account'),
      label: t('account.signOut'),
      icon: LogOut,
      keywords: t('palette.keywords.signOut'),
      run: () => emit('logout'),
    });
    return list;
  });

  const result = computed(() =>
    paletteSections({
      query: query.value,
      routes: routes.value,
      commands: commands.value,
      recent: index.recent,
      vehicle: vehicle.value,
      openRoute: openRoute.value,
    })
  );
  // Every item in order, each with its place for the keyboard.
  const items = computed(() => result.value.sections.flatMap((s) => s.items));
  const place = computed(() => new Map(items.value.map((item, i) => [item.key, i])));
  const optionId = (i) => `gq-palette-option-${i}`;
  const activeId = computed(() => (items.value[active.value] ? optionId(active.value) : null));

  const isOpenRoute = (row) => row.vehicleId === vehicle.value && row.id === openRoute.value;
  const routeName = (row) =>
    [row.spoken, row.vehicleName, isOpenRoute(row) && t('palette.onShowSpoken')]
      .filter(Boolean)
      .join(', ');
  const commandName = (command) =>
    [command.spoken || command.label, command.hint, command.checked && t('palette.current')]
      .filter(Boolean)
      .join(', ');

  // The routes are on their way, or could not be loaded, and there are none to show yet.
  const waiting = computed(() => !routes.value.length && index.state === 'loading');
  const failed = computed(() => index.state === 'error');
  const failure = computed(() => describeError(index.error)?.message || '');

  const typed = computed(() => query.value.trim());
  const status = computed(() => {
    const { matched, total } = result.value;
    if (waiting.value) return t('palette.loading');
    if (!typed.value) return t('palette.routes', total);
    const commandCount = items.value.filter((i) => i.kind === 'command').length;
    const parts = [];
    if (matched) {
      parts.push(
        matched > items.value.length - commandCount
          ? t('palette.shown', { shown: items.value.length - commandCount, matched })
          : t('palette.routes', matched)
      );
    }
    if (commandCount) parts.push(t('palette.commands', commandCount));
    return parts.join(', ') || t('palette.noResults');
  });

  watch(query, () => (active.value = 0));
  watch(items, (now) => {
    if (active.value >= now.length) active.value = Math.max(0, now.length - 1);
  });
  // The active option stays in view.
  watch([active, items], async () => {
    await nextTick();
    list.value?.querySelector(`#${optionId(active.value)}`)?.scrollIntoView({ block: 'nearest' });
  });

  watch(open, async (isOpen) => {
    if (!isOpen) return;
    returnFocus = document.activeElement;
    query.value = '';
    active.value = 0;
    index.load();
    await nextTick();
    input.value?.focus();
  });

  function close({ restoreFocus = true } = {}) {
    hide();
    if (restoreFocus) nextTick(() => returnFocus?.focus?.({ preventScroll: true }));
  }

  function run(item) {
    if (!item) return;
    close();
    if (item.kind === 'route') goToRoute(item.route.vehicleId, item.route.id);
    else item.command.run();
  }

  function move(by) {
    const count = items.value.length;
    if (!count) return;
    active.value = (((active.value + by) % count) + count) % count;
  }

  function onInputKeydown(event) {
    if (event.isComposing) return;
    const steps = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 };
    if (event.key in steps) {
      event.preventDefault();
      if (event.key.startsWith('Page')) {
        const last = items.value.length - 1;
        active.value = Math.max(0, Math.min(last, active.value + steps[event.key]));
      } else {
        move(steps[event.key]);
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run(items.value[active.value]);
    }
  }

  // Escape closes; Tab goes round the dialog's own controls.
  function onDialogKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') {
      const controls = [...event.currentTarget.querySelectorAll('input, button:not([disabled])')];
      if (!controls.length) return;
      const at = controls.indexOf(document.activeElement);
      event.preventDefault();
      const next = event.shiftKey ? at - 1 : at + 1;
      controls[(next + controls.length) % controls.length].focus();
    }
  }

  // Ctrl K or ⌘K, also in a text field: open, or close again.
  function onDocumentKeydown(event) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    if (event.key?.toLowerCase() !== 'k') return;
    event.preventDefault();
    if (open.value) close();
    else toggle();
  }
  onMounted(() => document.addEventListener('keydown', onDocumentKeydown));
  onBeforeUnmount(() => {
    document.removeEventListener('keydown', onDocumentKeydown);
    hide();
  });
  // Leaving the page another way (Back, say) closes it.
  watch(
    () => route.fullPath,
    () => open.value && close({ restoreFocus: false })
  );
</script>

<template>
  <Teleport to="body">
    <Transition name="gq-palette">
      <div
        v-if="open"
        class="fixed inset-0 z-[90] flex items-start justify-center px-3 pt-3 sm:pt-[12vh]"
        data-palette
      >
        <div
          class="absolute inset-0 bg-scrim/40 dark:bg-scrim/60"
          aria-hidden="true"
          @pointerdown="close()"
        />
        <div
          role="dialog"
          aria-modal="true"
          :aria-label="t('palette.dialog')"
          class="gq-palette-panel relative flex max-h-[calc(100dvh-1.5rem)] w-full max-w-[640px] flex-col overflow-hidden rounded-lg border border-line-strong bg-surface shadow-2xl sm:max-h-[min(76vh,640px)]"
          @keydown="onDialogKeydown"
        >
          <div class="flex items-center gap-3 border-b border-line px-4">
            <Search class="h-[18px] w-[18px] flex-none text-subtle" aria-hidden="true" />
            <input
              ref="input"
              v-model="query"
              type="text"
              role="combobox"
              :aria-label="t('palette.input')"
              aria-autocomplete="list"
              aria-controls="gq-palette-list"
              :aria-expanded="items.length > 0"
              :aria-activedescendant="activeId || undefined"
              aria-describedby="gq-palette-help"
              :placeholder="t('palette.placeholder')"
              autocomplete="off"
              spellcheck="false"
              class="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-fg placeholder:text-faint focus:outline-none"
              @keydown="onInputKeydown"
            />
            <button
              type="button"
              class="flex h-8 flex-none items-center justify-center rounded border border-line-strong px-2 text-subtle transition-colors hover:bg-raised hover:text-fg"
              :aria-label="t('common.close')"
              @click="close()"
            >
              <kbd class="hidden font-mono text-[11px] sm:inline">Esc</kbd>
              <X class="h-4 w-4 sm:hidden" aria-hidden="true" />
            </button>
            <p id="gq-palette-help" class="sr-only">
              {{ t('palette.help') }}
            </p>
          </div>

          <div ref="list" class="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2">
            <div v-if="waiting" class="px-4 py-3" data-palette-state="loading">
              <p class="mb-2 text-sm text-muted">{{ t('palette.loading') }}</p>
              <BaseProgress :label="t('palette.loading')" class="w-32" />
            </div>
            <div
              v-else-if="failed"
              class="mx-2 mb-1 flex items-start gap-3 rounded border border-danger/40 bg-danger/10 px-3 py-2.5 text-sm"
              data-palette-state="error"
            >
              <CircleAlert class="mt-0.5 h-4 w-4 flex-none text-danger" aria-hidden="true" />
              <div class="min-w-0 flex-1">
                <p class="font-medium text-fg">{{ t('palette.failed') }}</p>
                <p class="text-muted">{{ failure }}</p>
              </div>
              <BaseButton variant="secondary" size="sm" @click="index.load({ force: true })">
                {{ t('common.tryAgain') }}
              </BaseButton>
            </div>

            <div id="gq-palette-list" role="listbox" :aria-label="t('palette.results')">
              <div
                v-for="section in result.sections"
                :key="section.id"
                role="group"
                :aria-labelledby="`gq-palette-${section.id}`"
                class="mb-1 last:mb-0"
              >
                <p
                  :id="`gq-palette-${section.id}`"
                  class="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle"
                >
                  {{ section.label }}
                </p>
                <div
                  v-for="item in section.items"
                  :id="optionId(place.get(item.key))"
                  :key="item.key"
                  role="option"
                  :aria-selected="place.get(item.key) === active"
                  :aria-label="
                    item.kind === 'route' ? routeName(item.route) : commandName(item.command)
                  "
                  :data-palette-item="item.key"
                  class="mx-2 flex min-h-[40px] cursor-pointer items-center gap-3 rounded px-3 py-2 text-sm"
                  :class="
                    place.get(item.key) === active ? 'bg-raised text-fg' : 'text-fg-secondary'
                  "
                  @pointerdown.prevent
                  @mousemove="active = place.get(item.key)"
                  @click="run(item)"
                >
                  <template v-if="item.kind === 'route'">
                    <component
                      :is="item.recent ? History : RouteIcon"
                      class="h-4 w-4 flex-none text-subtle"
                      aria-hidden="true"
                    />
                    <!-- On a phone the time goes on a line of its own. -->
                    <span class="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-baseline">
                      <span class="truncate">{{ item.route.dayLabel }}</span>
                      <span class="mx-1.5 hidden text-faint sm:inline" aria-hidden="true">·</span>
                      <span class="whitespace-nowrap font-mono">{{ item.route.range }}</span>
                    </span>
                    <span
                      v-if="item.route.vehicleName"
                      class="hidden max-w-[10rem] truncate text-xs text-subtle sm:inline"
                      >{{ item.route.vehicleName }}</span
                    >
                    <span
                      v-if="isOpenRoute(item.route)"
                      class="text-[11px] font-medium text-accent"
                      >{{ t('palette.onShow') }}</span
                    >
                    <span class="w-[4.5rem] flex-none text-right font-mono text-xs text-subtle">{{
                      item.route.duration
                    }}</span>
                  </template>
                  <template v-else>
                    <component
                      :is="item.command.icon"
                      class="h-4 w-4 flex-none text-subtle"
                      aria-hidden="true"
                    />
                    <span class="min-w-0 flex-1 truncate">{{ item.command.label }}</span>
                    <span v-if="item.command.hint" class="truncate text-xs text-subtle">{{
                      item.command.hint
                    }}</span>
                    <Check
                      v-if="item.command.checked"
                      class="h-4 w-4 flex-none text-accent"
                      aria-hidden="true"
                    />
                  </template>
                </div>
              </div>
            </div>

            <div
              v-if="typed && !items.length && !waiting"
              class="px-4 py-8 text-center text-sm text-muted"
              data-palette-state="none"
            >
              <p class="text-fg-secondary">{{ t('palette.noMatch', { query: typed }) }}</p>
              <p class="mt-1">{{ t('palette.tryHint') }}</p>
            </div>
          </div>

          <div
            class="flex items-center justify-between gap-3 border-t border-line px-4 py-2 text-xs text-subtle"
          >
            <span role="status" class="font-mono" data-palette-status>{{ status }}</span>
            <span class="hidden items-center gap-3 sm:flex" aria-hidden="true">
              <span
                ><kbd class="gq-palette-kbd">↑</kbd><kbd class="gq-palette-kbd">↓</kbd>
                {{ t('palette.keyMove') }}</span
              >
              <span><kbd class="gq-palette-kbd">↵</kbd> {{ t('palette.keyOpen') }}</span>
              <span><kbd class="gq-palette-kbd">Esc</kbd> {{ t('palette.keyClose') }}</span>
            </span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
  .gq-palette-kbd {
    @apply mr-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-sm border border-line-strong px-1 font-mono text-[10px] text-subtle;
  }

  /* In: the backdrop fades, the panel drops in by a few pixels; out: a quick fade. */
  .gq-palette-enter-active,
  .gq-palette-enter-active .gq-palette-panel {
    transition:
      opacity 150ms ease-out,
      transform 150ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .gq-palette-leave-active {
    transition: opacity 90ms ease-in;
  }
  .gq-palette-enter-from,
  .gq-palette-leave-to {
    opacity: 0;
  }
  .gq-palette-enter-from .gq-palette-panel {
    transform: translateY(-8px) scale(0.985);
  }

  @media (prefers-reduced-motion: reduce) {
    .gq-palette-enter-active,
    .gq-palette-enter-active .gq-palette-panel,
    .gq-palette-leave-active {
      transition: none;
    }
  }
</style>
