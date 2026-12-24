<script setup>
  // Routes side by side (12, R17): two to four routes of one vehicle, each under a letter of
  // its own (A–D) with its colour. The routes are in the URL (?vehicle=…&a=…&b=…), so Back, a
  // reload or a link shows the same ones. Here the routes as chips (each a link to its route,
  // each removable), "Add route", their figures next to each other, and all of them on one
  // map, with whether they went the same way.
  import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { useRoute, useRouter } from 'vue-router';
  import { Activity, Car, Check, ChevronDown, CircleAlert, X } from '@lucide/vue';
  import { errorText } from '@/api/errors';
  import { setPageTitle } from '@/composables/usePageTitle';
  import { numberFormat } from '@/i18n/locale';
  import { useRouteIndexStore } from '@/stores/routeIndexStore';
  import { useToastStore } from '@/stores/toastStore';
  import { useCompareStore } from '@/stores/compareStore';
  import { speedRoute, trackAt } from './map/routeSpeed';
  import { prepareRoute, timeAtX, xAtTime } from './compare/compareSeries';
  import BaseAlert from './ui/BaseAlert.vue';
  import BaseButton from './ui/BaseButton.vue';
  import BaseEmptyState from './ui/BaseEmptyState.vue';
  import BaseMenu from './ui/BaseMenu.vue';
  import BaseSkeleton from './ui/BaseSkeleton.vue';
  import CompareCharts from './compare/CompareCharts.vue';
  import CompareMap from './compare/CompareMap.vue';
  import CompareTiles from './compare/CompareTiles.vue';
  import RouteAdder from './compare/RouteAdder.vue';
  import RouteBadge from './compare/RouteBadge.vue';
  import {
    MAX_ROUTES,
    compareTiles,
    similarRoutes,
    slotsOf,
    withRoute,
    withoutLetter,
  } from './compare/compareRoutes';
  import { pathVerdict } from './compare/comparePaths';
  import { routeFigures } from './routes/routeFormat';

  defineProps({
    token: { type: String, default: null },
  });
  // Declared so the listeners App passes to every page do not land on the root element.
  defineEmits(['authenticated', 'logout']);

  const { t } = useI18n();
  const route = useRoute();
  const router = useRouter();
  const toasts = useToastStore();
  const index = useRouteIndexStore();
  const compare = useCompareStore();

  const vehicles = computed(() => index.vehicles || []);
  const vehicleId = computed(() => (route.query.vehicle ? String(route.query.vehicle) : null));
  const vehicle = computed(
    () => vehicles.value.find((v) => v.DeviceID === vehicleId.value) || null
  );
  const name = (v) => v?.ProfileName || t('common.unnamedVehicle');
  const routes = computed(() => (vehicle.value && index.routesOf[vehicle.value.DeviceID]) || null);
  const stats = computed(() => (vehicle.value && index.statsOf[vehicle.value.DeviceID]) || null);
  const statsState = computed(() =>
    stats.value ? 'ready' : (vehicle.value && index.statsState[vehicle.value.DeviceID]) || 'loading'
  );

  const slots = computed(() => slotsOf(route.query));
  const picked = computed(() =>
    slots.value.map((slot) => {
      const row = routes.value?.find((r) => r.id === slot.id) || null;
      return {
        ...slot,
        route: row,
        figures: row ? routeFigures(row, stats.value?.[row.id], 60) : null,
      };
    })
  );
  const tiles = computed(() => compareTiles(slots.value, stats.value));

  // The routes' tracks, for the map: loaded once the vehicle's routes say they are its own.
  watch(
    () => [vehicle.value?.DeviceID, routes.value, slots.value.map((slot) => slot.id).join()],
    ([device]) => {
      if (!device || !routes.value) return;
      const ids = slots.value.map((slot) => slot.id);
      compare.open(
        device,
        ids.filter((id) => routes.value.some((r) => r.id === id))
      );
    },
    { immediate: true }
  );
  // speedRoute and prepareRoute of a track once: it stays the same as the charts' readings
  // come.
  const trackOf = new WeakMap();
  function fromTrack(entry) {
    if (!trackOf.has(entry.track)) {
      const prepared = prepareRoute(entry.track);
      // Time from the start: from the route's first reading of any kind.
      if (Number.isFinite(entry.span?.first)) prepared.start = entry.span.first;
      if (Number.isFinite(entry.span?.last)) prepared.end = entry.span.last;
      trackOf.set(entry.track, { shown: speedRoute(entry.track), prepared });
    }
    return trackOf.get(entry.track);
  }
  const mapRoutes = computed(() =>
    picked.value.map((slot) => {
      const entry = compare.routes[slot.id];
      const ready = entry?.state === 'ready' ? fromTrack(entry) : null;
      return {
        letter: slot.letter,
        id: slot.id,
        route: slot.route,
        state: entry?.state || 'loading',
        shown: ready?.shown || null,
        prepared: ready?.prepared || null,
        entry: entry || null,
      };
    })
  );
  // The charts' cursor on the map: where each route was at its moment there.
  const mapCursor = computed(() => {
    const x = compare.cursor?.x;
    if (!Number.isFinite(x)) return [];
    return mapRoutes.value
      .filter((r) => r.shown?.track.length)
      .map((r) => {
        const at = trackAt(r.shown.track, timeAtX(r.prepared, x, compare.align));
        return at && { letter: r.letter, lngLat: at.lngLat };
      })
      .filter(Boolean);
  });
  // Pointing at a route on the map: its moment there, on the charts.
  function onMapPoint(point) {
    if (!point) return compare.hideCursor('map');
    const r = mapRoutes.value.find((route) => route.letter === point.letter);
    const x = r?.prepared && xAtTime(r.prepared, point.t, compare.align);
    if (Number.isFinite(x)) compare.showCursor(x, 'map');
    else compare.hideCursor('map');
  }
  // Whether they went the same way: once every track is in. Worked out again only when a
  // track changes, not as the charts' readings come.
  let pathFor = [];
  let pathWas = null;
  const path = computed(() => {
    const routes = mapRoutes.value;
    if (routes.length < 2 || routes.some((r) => r.state !== 'ready')) return null;
    const same =
      pathFor.length === routes.length &&
      routes.every((r, i) => pathFor[i].letter === r.letter && pathFor[i].shown === r.shown);
    if (!same) {
      pathFor = routes.map((r) => ({ letter: r.letter, shown: r.shown }));
      pathWas = pathVerdict(Object.fromEntries(routes.map((r) => [r.letter, r.shown.points])));
    }
    return pathWas;
  });
  // Until every track is in: the badge's place is kept (on a phone it has a line of its
  // own), so the page below doesn't move when it comes.
  const pathPending = computed(
    () => picked.value.length >= 2 && mapRoutes.value.some((r) => r.state === 'loading')
  );
  const pathText = computed(() => {
    const verdict = path.value;
    if (!verdict) return '';
    if (verdict.kind === 'same') return t('compare.path.same', { n: verdict.count });
    if (verdict.kind === 'some') {
      return t('compare.path.some', {
        routes: verdict.letters.map((letter) => letter.toUpperCase()).join(', '),
      });
    }
    return t('compare.path.different');
  });
  const full = computed(() => slots.value.length >= MAX_ROUTES);

  // For "Add route": the routes about as long as the first one picked.
  const one = numberFormat({ minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const first = computed(() => slots.value[0] || null);
  const similar = computed(() =>
    first.value
      ? similarRoutes(routes.value, stats.value, first.value.id, {
          except: slots.value.map((slot) => slot.id),
        })
      : []
  );
  const similarTo = computed(() => {
    const km = first.value && stats.value?.[first.value.id]?.distanceKm;
    return km ? { letter: first.value.letter.toUpperCase(), km: `${one.format(km)} km` } : null;
  });

  watch(() => t('page.compare'), setPageTitle, { immediate: true });

  // Said to screen readers after a change: emptied first, so the same words twice are said.
  const spoken = ref('');
  function say(words) {
    spoken.value = '';
    nextTick(() => (spoken.value = words));
  }

  // A link to a vehicle or routes that aren't (any more) in this account: say so and leave
  // them out. Without a vehicle: the one the dashboard showed last, else the first.
  function settle() {
    if (!index.vehicles?.length) return;
    if (!vehicle.value) {
      const fallback =
        vehicles.value.find((v) => v.DeviceID === index.currentVehicle) || vehicles.value[0];
      if (vehicleId.value) {
        toasts.show({
          id: 'link',
          message: () => t('route.vehicleMissingShowing', { name: name(fallback) }),
        });
      }
      router.replace({ query: { vehicle: fallback.DeviceID } });
      return;
    }
    if (!routes.value) return;
    const missing = slots.value.filter((slot) => !routes.value.some((r) => r.id === slot.id));
    if (missing.length) {
      let query = route.query;
      for (const slot of missing) query = withoutLetter(query, slot.letter);
      toasts.show({ id: 'link', message: () => t('compare.routeMissing', missing.length) });
      router.replace({ query });
    }
  }
  async function load(options) {
    await index.load(options);
    settle();
  }
  watch([vehicleId, () => route.query, routes], settle);
  watch(
    () => vehicle.value?.DeviceID,
    (id) => {
      if (!id) return;
      index.setCurrentVehicle(id);
      index.loadStats(id);
    },
    { immediate: true }
  );
  onMounted(() => load());
  // The tracks stay for a while (Back to here is at once); only those on their way stop.
  onUnmounted(() => compare.pause());

  function chooseVehicle(v, close) {
    close({ focusTrigger: true });
    if (v.DeviceID !== vehicleId.value) router.push({ query: { vehicle: v.DeviceID } });
  }

  // Adding and taking off: the URL changes (Back undoes it); the focus stays at hand.
  const focus = (selector) => document.querySelector(selector)?.focus();
  async function add(id) {
    const query = withRoute(route.query, id);
    if (!query) return;
    const letter = slotsOf(query).find((slot) => slot.id === id).letter;
    const row = routes.value?.find((r) => r.id === id);
    await router.push({ query });
    say(t('compare.added', { route: row?.spoken || '', letter: letter.toUpperCase() }));
    await nextTick();
    // Back to "Add route" for the next one; with four in, to the new route's chip.
    if (document.querySelector('[data-add-route]')?.disabled) {
      focus(`[data-compare-chip="${letter}"] [data-remove]`);
    } else focus('[data-add-route]');
  }
  async function remove(letter) {
    const at = slots.value.findIndex((slot) => slot.letter === letter);
    const next = slots.value[at + 1] || slots.value[at - 1];
    await router.push({ query: withoutLetter(route.query, letter) });
    say(t('compare.removed', { letter: letter.toUpperCase() }));
    await nextTick();
    focus(next ? `[data-compare-chip="${next.letter}"] [data-remove]` : '[data-add-route]');
  }

  const startOf = (row) => row.range.split(' – ')[0];
</script>

<template>
  <div v-if="token" class="min-w-0">
    <main
      id="main"
      data-skip-target
      class="mx-auto max-w-[1600px] space-y-4 px-4 pb-8 pt-3 focus:outline-none max-lg:gq-enter sm:px-6 lg:pt-5"
    >
      <header class="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <div class="min-w-0">
          <p class="flex min-h-[20px] items-center gap-1 text-xs text-muted">
            <BaseMenu
              v-if="vehicles.length > 1 && vehicle"
              :label="t('vehicle.menu')"
              align="start"
              panel-class="w-64"
            >
              <template #trigger="{ attrs }">
                <button
                  v-bind="attrs"
                  type="button"
                  class="-mx-1 inline-flex items-center gap-1 rounded px-1 hover:bg-raised hover:text-fg"
                  :aria-label="t('vehicle.change', { name: name(vehicle) })"
                  data-compare-vehicle
                >
                  {{ name(vehicle) }}
                  <ChevronDown class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </template>
              <template #default="{ close }">
                <button
                  v-for="v in vehicles"
                  :key="v.DeviceID"
                  type="button"
                  role="menuitemradio"
                  :aria-checked="v.DeviceID === vehicleId"
                  class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-fg-secondary hover:bg-raised hover:text-fg focus:bg-raised focus:text-fg focus:outline-none"
                  @click="chooseVehicle(v, close)"
                >
                  <Car class="h-4 w-4 shrink-0 text-subtle" aria-hidden="true" />
                  <span class="min-w-0 flex-1 truncate">{{ name(v) }}</span>
                  <Check
                    v-if="v.DeviceID === vehicleId"
                    class="h-4 w-4 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                </button>
              </template>
            </BaseMenu>
            <router-link
              v-else-if="vehicle"
              :to="{ path: '/vehicles', query: { vehicle: vehicle.DeviceID } }"
              class="rounded hover:text-fg hover:underline"
              >{{ name(vehicle) }}</router-link
            >
            <span v-if="vehicle" aria-hidden="true">/</span>
            <span>{{ t('compare.crumb') }}</span>
          </p>
          <h1 class="mt-1 text-[22px] font-semibold tracking-tight text-fg">
            {{ t('compare.title') }}
          </h1>
        </div>
        <p
          v-if="path && picked.length >= 2"
          class="gq-enter inline-flex h-8 items-center gap-2 rounded border border-line-strong px-2.5 text-xs text-fg-secondary"
          :title="t('compare.path.why')"
          :data-compare-path="path.kind"
        >
          <span
            class="h-2 w-2 rounded-full"
            :class="path.kind === 'different' ? 'bg-faint' : 'bg-accent'"
            aria-hidden="true"
          ></span>
          {{ pathText }}
        </p>
        <BaseSkeleton v-else-if="pathPending" class="h-8 w-44" aria-hidden="true" />
      </header>

      <div v-if="!index.vehicles && index.state !== 'error'" class="space-y-3" aria-busy="true">
        <span class="sr-only">{{ t('vehicles.loading') }}</span>
        <BaseSkeleton class="h-10 w-80 max-w-full" />
        <BaseSkeleton class="h-[104px]" />
      </div>
      <BaseEmptyState
        v-else-if="!index.vehicles"
        :icon="CircleAlert"
        tone="danger"
        class="rounded-lg border border-dashed border-line py-12"
        :title="t('route.vehiclesFailed')"
        :description="errorText(index.error)"
      >
        <BaseButton variant="secondary" size="sm" @click="load({ force: true })">
          {{ t('common.tryAgain') }}
        </BaseButton>
      </BaseEmptyState>
      <BaseEmptyState
        v-else-if="!vehicles.length"
        :icon="Car"
        class="rounded-lg border border-dashed border-line py-16"
        :title="t('route.noVehicle')"
        :description="t('route.noVehicleText')"
      />

      <template v-else-if="vehicle">
        <section
          :aria-label="t('compare.routes')"
          class="flex flex-wrap items-center gap-2"
          data-compare-routes
        >
          <ul v-if="picked.length" class="contents">
            <li
              v-for="slot in picked"
              :key="slot.letter"
              class="flex h-10 min-w-0 max-w-full items-center gap-2.5 rounded border border-line-strong bg-surface pl-2.5 pr-1"
              :data-compare-chip="slot.letter"
            >
              <RouteBadge :letter="slot.letter" />
              <template v-if="slot.route">
                <router-link
                  :to="{ path: '/', query: { vehicle: vehicle.DeviceID, route: slot.id } }"
                  class="truncate rounded font-medium text-fg hover:underline"
                  :aria-label="
                    t('compare.open', {
                      letter: slot.letter.toUpperCase(),
                      route: slot.figures.spoken,
                    })
                  "
                  >{{ slot.route.dayLabel }} · {{ startOf(slot.route) }}</router-link
                >
                <span
                  v-if="slot.figures.distance"
                  class="whitespace-nowrap font-mono text-xs text-muted"
                  >{{ slot.figures.distance }}</span
                >
              </template>
              <!-- about as wide as the day, time and distance, so the row wraps as it will -->
              <template v-else>
                <BaseSkeleton class="h-4 w-48" />
                <BaseSkeleton class="h-3 w-12" />
              </template>
              <button
                type="button"
                class="flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted hover:bg-raised hover:text-fg"
                :aria-label="t('compare.remove', { letter: slot.letter.toUpperCase() })"
                :title="t('compare.remove', { letter: slot.letter.toUpperCase() })"
                data-remove
                @click="remove(slot.letter)"
              >
                <X class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          </ul>
          <RouteAdder
            :routes="routes || []"
            :stats="stats"
            :slots="slots"
            :similar="similar"
            :similar-to="similarTo"
            :full="full"
            @pick="add"
          />
          <span class="ml-1 text-xs text-muted" data-compare-limit>{{ t('compare.limit') }}</span>
        </section>

        <BaseEmptyState
          v-if="picked.length < 2"
          :icon="Activity"
          class="rounded-lg border border-dashed border-line py-12"
          :title="picked.length ? t('compare.oneMore') : t('compare.pickTitle')"
          :description="
            picked.length
              ? t('compare.oneMoreText', { letter: picked[0].letter.toUpperCase() })
              : t('compare.pickText')
          "
          data-compare-empty
        />
        <template v-else>
          <BaseAlert v-if="statsState === 'error'" tone="danger" data-compare-stats-error>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span class="min-w-0 flex-1">{{ t('compare.statsFailed') }}</span>
              <button
                type="button"
                class="font-medium text-accent hover:underline"
                @click="index.loadStats(vehicle.DeviceID, { force: true })"
              >
                {{ t('common.tryAgain') }}
              </button>
            </div>
          </BaseAlert>
          <CompareTiles :tiles="tiles" :loading="statsState === 'loading'" />
          <CompareMap
            :routes="mapRoutes"
            :cursor="mapCursor"
            @retry="compare.retry"
            @point="onMapPoint"
          />
          <CompareCharts :routes="mapRoutes" />
        </template>
      </template>

      <p class="sr-only" aria-live="polite" data-compare-spoken>{{ spoken }}</p>
    </main>
  </div>
</template>
