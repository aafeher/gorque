<script setup>
  // The vehicle profile from Torque Pro, labelled and grouped (engine, fuel, corrections,
  // uploads), folded away under the route. It moves to the vehicles page later.
  import { computed } from 'vue';
  import { Car, ChevronDown } from '@lucide/vue';
  import { displacementText, fuelTypeName, formatDayTime, vehicleGroups } from './vehicleProfile';

  const props = defineProps({
    device: { type: Object, required: true },
  });

  const groups = computed(() => vehicleGroups(props.device));
  // "1.8 L petrol · last upload Dec 20, 2026, 16:02" next to the title.
  const summary = computed(() => {
    const fuel = fuelTypeName(props.device.ProfileFuelType).toLowerCase();
    const engine = [displacementText(props.device), fuel].filter(Boolean).join(' ');
    const last = new Date(props.device.LastSeen);
    const upload =
      !Number.isNaN(last.getTime()) && last.getFullYear() > 2000
        ? `last upload ${formatDayTime(last)}`
        : '';
    return [engine, upload].filter(Boolean).join(' · ');
  });
</script>

<template>
  <details class="group rounded-lg border border-line bg-surface shadow-sm">
    <summary
      class="flex min-h-[52px] cursor-pointer list-none items-center gap-3 rounded-lg px-4 py-2 hover:bg-raised [&::-webkit-details-marker]:hidden"
    >
      <Car class="h-[18px] w-[18px] flex-none text-muted" aria-hidden="true" />
      <span class="whitespace-nowrap text-[15px] font-semibold text-fg">Vehicle details</span>
      <span class="hidden min-w-0 truncate text-xs text-muted sm:inline">{{ summary }}</span>
      <ChevronDown
        class="ml-auto h-4 w-4 flex-none text-muted transition-transform group-open:rotate-180"
        aria-hidden="true"
      />
    </summary>

    <div class="border-t border-line p-4">
      <div class="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
        <section
          v-for="group in groups"
          :key="group.id"
          :aria-labelledby="`vehicle-${group.id}`"
          :data-group="group.id"
          class="min-w-0 rounded border border-line p-3"
        >
          <h3
            :id="`vehicle-${group.id}`"
            class="mb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted"
          >
            {{ group.title }}
          </h3>
          <dl class="divide-y divide-line">
            <div
              v-for="field in group.fields"
              :key="field.id"
              :data-field="field.id"
              class="flex items-baseline justify-between gap-4 py-2"
            >
              <dt class="min-w-0">
                <span class="block text-sm text-fg-secondary">{{ field.label }}</span>
                <span v-if="field.hint" class="mt-0.5 block text-[11px] leading-snug text-muted">
                  {{ field.hint }}
                </span>
              </dt>
              <dd
                class="text-right font-mono text-sm tabular-nums"
                :class="[
                  field.value === 'Not set' || field.value === '—' ? 'text-subtle' : 'text-fg',
                  field.mono ? 'min-w-0 break-all text-xs' : 'whitespace-nowrap',
                ]"
              >
                {{ field.value }}
              </dd>
            </div>
          </dl>
        </section>
      </div>
      <p class="mt-3 text-xs text-muted">
        From the vehicle profile in Torque Pro; it updates with every upload. Change it in Torque
        under Vehicle profiles.
      </p>
    </div>
  </details>
</template>
