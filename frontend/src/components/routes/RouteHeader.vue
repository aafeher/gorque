<script setup>
  // Title of the selected route ("Sat, Jun 21, 2025 · 12:44 – 13:18") under the vehicle name,
  // with buttons to step to the earlier or the later route, "Compare" (R17), which puts it
  // next to other routes, and "GPX", which saves its track for map apps. The name leads to
  // the vehicle's page (its Torque profile and totals).
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { Activity, ArrowLeft, ChevronLeft, ChevronRight, Download } from '@lucide/vue';

  const props = defineProps({
    vehicleName: { type: String, default: '' },
    vehicleId: { type: String, default: null },
    // A row of toRoutes(): { id, dayLabel, range, spoken }.
    item: { type: Object, required: true },
    earlier: { type: Object, default: null },
    later: { type: Object, default: null },
    // Where "Compare" goes: the compare page with this route on it.
    compareTo: { type: Object, default: null },
    // "GPX": 'ready', 'loading' (the track and its speeds on their way), 'none' (no GPS
    // positions), or null for no button.
    gpx: { type: String, default: null },
  });
  // back: on a phone, return to the route list; gpx: save the track.
  const emit = defineEmits(['go', 'back', 'gpx']);
  const { t } = useI18n();
  const gpxTitle = computed(() =>
    props.gpx === 'none'
      ? t('route.header.gpxNone')
      : props.gpx === 'loading'
        ? t('route.header.gpxLoading')
        : t('route.header.gpxTitle')
  );
  const when = (row) => `${row.dayLabel} ${row.range}`;

  const buttonClass =
    'inline-flex h-10 items-center gap-2 rounded border border-line bg-surface px-2.5 text-sm font-medium text-fg-secondary transition-colors hover:bg-raised hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-surface disabled:hover:text-fg-secondary max-sm:w-10 max-sm:justify-center max-sm:px-0 sm:px-3';
  const stepClass =
    'inline-flex h-10 w-10 items-center justify-center rounded border border-line bg-surface text-fg-secondary transition-colors hover:bg-raised hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-surface';
</script>

<template>
  <header class="flex items-end justify-between gap-3">
    <div class="min-w-0">
      <button
        type="button"
        class="-ml-2 mb-1 inline-flex h-10 items-center gap-1.5 rounded px-2 text-sm font-medium text-accent hover:bg-raised lg:hidden"
        @click="emit('back')"
      >
        <ArrowLeft class="h-4 w-4" aria-hidden="true" />
        {{ t('route.header.back') }}
      </button>
      <!-- The link is 24 px tall for a finger (its padding reaches into the gaps around it),
           the line keeps its height. -->
      <p v-if="vehicleName" class="flex text-xs text-muted">
        <router-link
          v-if="vehicleId"
          :to="{ path: '/vehicles', query: { vehicle: vehicleId } }"
          data-vehicle-link
          class="-my-1 block min-w-0 truncate rounded py-1 hover:text-fg hover:underline"
          >{{ vehicleName }}</router-link
        >
        <span v-else class="min-w-0 truncate">{{ vehicleName }}</span>
      </p>
      <!-- On small screens the time range goes on a line of its own. -->
      <!-- A new route: the title fades in (7.2). -->
      <h1 :key="item.id" class="gq-enter mt-1 text-xl font-semibold tracking-tight text-fg">
        <span>{{ item.dayLabel }}</span
        ><span class="mx-2 hidden font-normal text-muted sm:inline" aria-hidden="true">·</span
        ><span class="sr-only">, </span
        ><span class="block whitespace-nowrap font-mono text-lg font-medium sm:inline">{{
          item.range
        }}</span>
      </h1>
    </div>
    <div class="flex flex-none items-center gap-2">
      <router-link
        v-if="compareTo"
        :to="compareTo"
        :class="buttonClass"
        :title="t('route.header.compareTitle')"
        data-compare-link
      >
        <Activity class="h-4 w-4" aria-hidden="true" />
        <span class="max-sm:sr-only">{{ t('route.header.compare') }}</span>
      </router-link>
      <button
        v-if="gpx"
        type="button"
        :class="buttonClass"
        :disabled="gpx !== 'ready'"
        :aria-label="t('route.header.gpx')"
        :title="gpxTitle"
        :data-gpx="gpx"
        @click="emit('gpx')"
      >
        <Download class="h-4 w-4" aria-hidden="true" />
        <span class="max-sm:sr-only">GPX</span>
      </button>
      <nav :aria-label="t('route.header.nav')" class="flex items-center gap-2">
        <button
          type="button"
          :class="stepClass"
          :disabled="!earlier"
          :aria-label="
            earlier
              ? t('route.header.earlierSpoken', { route: earlier.spoken })
              : t('route.header.earlier')
          "
          :title="
            earlier
              ? t('route.header.earlierTitle', { route: when(earlier) })
              : t('route.header.noEarlier')
          "
          @click="emit('go', earlier)"
        >
          <ChevronLeft class="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
        <button
          type="button"
          :class="stepClass"
          :disabled="!later"
          :aria-label="
            later ? t('route.header.laterSpoken', { route: later.spoken }) : t('route.header.later')
          "
          :title="
            later ? t('route.header.laterTitle', { route: when(later) }) : t('route.header.noLater')
          "
          @click="emit('go', later)"
        >
          <ChevronRight class="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
      </nav>
    </div>
  </header>
</template>
