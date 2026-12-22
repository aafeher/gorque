<script setup>
  // The vehicle's newest routes (R16), by day, in the rows of the dashboard's route list;
  // each opens on the dashboard. "All N" leads to the whole list there. Routes under a
  // minute (mostly a single upload) are left out here; the list has them, dimmed.
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { CircleAlert, Route as RouteIcon } from '@lucide/vue';
  import BaseButton from '../ui/BaseButton.vue';
  import BaseEmptyState from '../ui/BaseEmptyState.vue';
  import BaseSkeleton from '../ui/BaseSkeleton.vue';
  import RouteRow from '../routes/RouteRow.vue';
  import { groupByDay, routeFigures, sparklineTop } from '../routes/routeFormat';

  // As many as the Torque profile beside them is about tall.
  const SHOWN = 6;

  const props = defineProps({
    vehicleId: { type: String, required: true },
    // Rows of toRoutes(), newest first; null while they load.
    routes: { type: Array, default: null },
    // routesState: loading | ready | error. stats: the figures by route id, or null.
    routesState: { type: String, default: 'ready' },
    stats: { type: Object, default: null },
    statsState: { type: String, default: 'ready' },
  });
  const emit = defineEmits(['retry']);
  const { t } = useI18n();

  const shown = computed(() => {
    const all = props.routes || [];
    const drives = all.filter((route) => !route.short);
    return (drives.length ? drives : all).slice(0, SHOWN);
  });
  const groups = computed(() => groupByDay(shown.value));
  // Drawn against the fastest stretch of all the vehicle's routes, as in the list.
  const top = computed(() => sparklineTop(props.stats));
  const figures = computed(() =>
    Object.fromEntries(
      shown.value.map((route) => [
        route.id,
        routeFigures(route, props.stats?.[route.id], top.value),
      ])
    )
  );
  const all = computed(() => ({ path: '/', query: { vehicle: props.vehicleId } }));
  const open = (route) => ({ path: '/', query: { vehicle: props.vehicleId, route: route.id } });
</script>

<template>
  <section
    aria-labelledby="recent-routes-title"
    data-recent-routes
    class="flex min-w-0 flex-col rounded-lg border border-line bg-surface px-3 py-4 shadow-sm"
  >
    <div class="flex items-baseline justify-between gap-3 px-1.5 pb-2">
      <h2 id="recent-routes-title" class="text-[15px] font-semibold text-fg">
        {{ t('vehicles.recent') }}
      </h2>
      <router-link
        v-if="routes?.length"
        :to="all"
        :aria-label="t('vehicles.allSpoken', { n: routes.length })"
        data-all-routes
        class="rounded text-[13px] font-medium text-accent hover:text-accent-hover hover:underline"
      >
        {{ t('vehicles.all', { n: routes.length }) }}
      </router-link>
    </div>

    <div v-if="!routes && routesState !== 'error'" class="space-y-2 px-1.5" aria-busy="true">
      <span class="sr-only">{{ t('route.loading') }}</span>
      <BaseSkeleton v-for="n in 4" :key="n" class="h-11" />
    </div>
    <BaseEmptyState
      v-else-if="!routes"
      :icon="CircleAlert"
      tone="danger"
      :title="t('route.routesFailed')"
    >
      <BaseButton variant="secondary" size="sm" @click="emit('retry')">
        {{ t('common.tryAgain') }}
      </BaseButton>
    </BaseEmptyState>
    <BaseEmptyState
      v-else-if="!routes.length"
      :icon="RouteIcon"
      :title="t('route.noRoutes')"
      :description="t('route.noRoutesText')"
    />
    <template v-else>
      <div
        v-for="group in groups"
        :key="group.day"
        role="group"
        :aria-labelledby="`recent-day-${group.day}`"
        class="mb-2 last:mb-0"
      >
        <h3
          :id="`recent-day-${group.day}`"
          class="px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle"
        >
          {{ group.label }}
        </h3>
        <ul class="space-y-0.5">
          <li v-for="route in group.routes" :key="route.id">
            <RouteRow
              :route="route"
              :figures="figures[route.id]"
              :loading="!stats && statsState === 'loading'"
              :to="open(route)"
            />
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>
