<script setup>
  // Title of the selected route ("Sat, Jun 21, 2025 · 12:44 – 13:18") under the vehicle name,
  // with buttons to step to the earlier or the later route.
  import { ChevronLeft, ChevronRight } from '@lucide/vue';

  defineProps({
    vehicleName: { type: String, default: '' },
    // A row of toRoutes(): { id, dayLabel, range, spoken }.
    item: { type: Object, required: true },
    earlier: { type: Object, default: null },
    later: { type: Object, default: null },
  });
  const emit = defineEmits(['go']);

  const stepClass =
    'inline-flex h-10 w-10 items-center justify-center rounded border border-line bg-surface text-fg-secondary transition-colors hover:bg-raised hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-surface';
</script>

<template>
  <header class="flex items-end justify-between gap-3">
    <div class="min-w-0">
      <p v-if="vehicleName" class="truncate text-xs text-muted">{{ vehicleName }}</p>
      <!-- On small screens the time range goes on a line of its own. -->
      <h1 class="mt-1 text-xl font-semibold tracking-tight text-fg">
        <span>{{ item.dayLabel }}</span
        ><span class="mx-2 hidden font-normal text-muted sm:inline" aria-hidden="true">·</span
        ><span class="sr-only">, </span
        ><span class="block whitespace-nowrap font-mono text-lg font-medium sm:inline">{{
          item.range
        }}</span>
      </h1>
    </div>
    <nav aria-label="Routes" class="flex flex-none items-center gap-2">
      <button
        type="button"
        :class="stepClass"
        :disabled="!earlier"
        :aria-label="earlier ? `Earlier route: ${earlier.spoken}` : 'Earlier route'"
        :title="earlier ? `Earlier: ${earlier.dayLabel} ${earlier.range}` : 'No earlier route'"
        @click="emit('go', earlier)"
      >
        <ChevronLeft class="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
      <button
        type="button"
        :class="stepClass"
        :disabled="!later"
        :aria-label="later ? `Later route: ${later.spoken}` : 'Later route'"
        :title="later ? `Later: ${later.dayLabel} ${later.range}` : 'No later route'"
        @click="emit('go', later)"
      >
        <ChevronRight class="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
    </nav>
  </header>
</template>
