<script setup>
  // The vehicle profile from Torque Pro (R16), labelled and grouped: engine, fuel,
  // corrections, uploads. Read-only: it comes with every upload. The groups go side by side
  // once the card has the room.
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { vehicleGroups } from '../routes/vehicleProfile';

  const props = defineProps({
    device: { type: Object, required: true },
  });

  const { t } = useI18n();
  const groups = computed(() => vehicleGroups(props.device));
</script>

<template>
  <section
    aria-labelledby="torque-profile-title"
    data-torque-profile
    class="torque-profile min-w-0 rounded-lg border border-line bg-surface px-[18px] py-4 shadow-sm"
  >
    <h2 id="torque-profile-title" class="text-[15px] font-semibold text-fg">
      {{ t('vehicles.profile') }}
    </h2>
    <p class="mt-1 text-xs text-muted">{{ t('vehicle.source') }}</p>

    <div class="groups mt-3 grid gap-x-6 gap-y-4">
      <section
        v-for="group in groups"
        :key="group.id"
        :aria-labelledby="`vehicle-${group.id}`"
        :data-group="group.id"
        class="min-w-0"
      >
        <h3
          :id="`vehicle-${group.id}`"
          class="pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle"
        >
          {{ group.title }}
        </h3>
        <dl>
          <div
            v-for="field in group.fields"
            :key="field.id"
            :data-field="field.id"
            class="flex items-baseline justify-between gap-4 border-t border-line py-2"
          >
            <dt class="min-w-0">
              <span class="block text-[13px] text-fg-secondary">{{ field.label }}</span>
              <span v-if="field.hint" class="mt-0.5 block text-[11px] leading-snug text-muted">
                {{ field.hint }}
              </span>
            </dt>
            <dd
              class="text-right font-mono text-[13px] tabular-nums"
              :class="[
                field.unset ? 'text-subtle' : 'text-fg',
                field.mono ? 'min-w-0 break-all text-xs' : 'whitespace-nowrap',
              ]"
            >
              {{ field.value }}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  </section>
</template>

<style scoped>
  .torque-profile {
    container-type: inline-size;
  }
  @container (min-width: 620px) {
    .groups {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
