<script setup>
  // One route in a list (8.2): the times and the distance; under them the duration, the
  // average speed and the route's speed over time. A button by default (the dashboard's
  // route list), or a link with `to` (the vehicles page's recent routes).
  import { RouterLink } from 'vue-router';
  import BaseSkeleton from '../ui/BaseSkeleton.vue';

  defineProps({
    // A row of toRoutes(), and what routeFigures() made of its figures.
    route: { type: Object, required: true },
    figures: { type: Object, required: true },
    selected: { type: Boolean, default: false },
    // The figures are on their way.
    loading: { type: Boolean, default: false },
    to: { type: [String, Object], default: null },
  });
</script>

<template>
  <component
    :is="to ? RouterLink : 'button'"
    :to="to || undefined"
    :type="to ? undefined : 'button'"
    :data-route-id="route.id"
    :aria-label="figures.spoken"
    :aria-current="selected ? 'true' : undefined"
    class="flex w-full flex-col gap-1 rounded border px-3 py-[9px] text-left transition-colors focus-visible:outline-offset-0"
    :class="selected ? 'border-line-strong bg-raised' : 'border-transparent hover:bg-raised'"
  >
    <span class="flex w-full items-center gap-2">
      <span v-if="selected" class="h-2 w-2 flex-none rounded-full bg-accent" aria-hidden="true" />
      <span
        class="flex-1 font-mono text-sm"
        :class="
          selected
            ? 'font-semibold text-fg'
            : route.short
              ? 'text-subtle'
              : 'font-medium text-fg-secondary'
        "
      >
        {{ route.range }}
      </span>
      <BaseSkeleton v-if="loading" class="h-3 w-12" />
      <span
        v-else-if="figures.distance"
        data-route-distance
        class="font-mono text-[13px]"
        :class="selected ? 'font-semibold text-accent' : 'text-fg-secondary'"
      >
        {{ figures.distance }}
      </span>
    </span>
    <span class="flex min-h-[18px] w-full items-center gap-2.5">
      <span
        data-route-detail
        class="whitespace-nowrap text-xs"
        :class="selected ? 'text-muted' : 'text-subtle'"
      >
        {{ figures.detail }}
      </span>
      <BaseSkeleton v-if="loading" class="h-2 min-w-[40px] flex-1" />
      <svg
        v-else-if="figures.sparkline"
        data-route-sparkline
        viewBox="0 0 100 20"
        preserveAspectRatio="none"
        class="h-[18px] min-w-[40px] flex-1"
        :class="selected ? 'text-accent' : 'text-subtle'"
        aria-hidden="true"
      >
        <path
          :d="figures.sparkline.area"
          fill="currentColor"
          :fill-opacity="selected ? 0.18 : 0.1"
        />
        <path
          :d="figures.sparkline.line"
          fill="none"
          stroke="currentColor"
          stroke-width="1.25"
          stroke-linejoin="round"
          vector-effect="non-scaling-stroke"
        />
      </svg>
    </span>
  </component>
</template>
