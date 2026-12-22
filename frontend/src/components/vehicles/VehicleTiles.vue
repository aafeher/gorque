<script setup>
  // The vehicle's totals (R16): routes, distance, driving time, average consumption, set as
  // the route summary's tiles are. The route count shows at once; the others when the
  // routes' figures are there (a dash when they couldn't be loaded).
  import { useI18n } from 'vue-i18n';
  import BaseButton from '../ui/BaseButton.vue';
  import BaseSkeleton from '../ui/BaseSkeleton.vue';

  defineProps({
    // totalTiles(): [{ id, label, parts, note, needsStats }]
    tiles: { type: Array, required: true },
    statsState: { type: String, default: 'ready' }, // loading | ready | error
  });
  const emit = defineEmits(['retry']);
  const { t } = useI18n();
</script>

<template>
  <section :aria-label="t('vehicles.totals')" class="vehicle-tiles">
    <dl class="grid gap-3">
      <div
        v-for="tile in tiles"
        :key="tile.id"
        :data-tile="tile.id"
        class="min-w-0 rounded-lg border border-line bg-surface px-3.5 py-3 shadow-sm"
      >
        <dt class="truncate text-xs text-muted">{{ tile.label }}</dt>
        <template v-if="tile.needsStats && statsState !== 'ready'">
          <dd class="mt-1.5 h-[30px]">
            <span
              v-if="statsState === 'error'"
              class="font-mono text-2xl font-semibold leading-tight text-subtle"
            >
              —
            </span>
            <BaseSkeleton v-else class="mt-1 h-6 w-16" />
          </dd>
          <dd class="mt-1 min-h-[16px]" />
        </template>
        <template v-else>
          <!-- The spaces are real text ("7 h 57 min"), as in the route summary. -->
          <dd class="gq-enter mt-1.5 flex flex-wrap items-baseline gap-x-1">
            <template v-for="(part, i) in tile.parts" :key="i">
              <template v-if="i">{{ ' ' }}</template>
              <span class="font-mono text-2xl font-semibold leading-tight tabular-nums text-fg">
                {{ part.value }}
              </span>
              <template v-if="part.unit">
                {{ ' ' }}
                <span class="mr-1 text-[13px] text-muted last:mr-0">{{ part.unit }}</span>
              </template>
            </template>
          </dd>
          <dd class="gq-enter mt-1 min-h-[16px] truncate text-[11px] text-muted">
            {{ tile.note }}
          </dd>
        </template>
      </div>
    </dl>
    <p
      v-if="statsState === 'error'"
      data-stats-state="error"
      role="status"
      class="mt-2 flex items-center gap-2 text-xs text-subtle"
    >
      {{ t('vehicles.statsFailed') }}
      <BaseButton variant="ghost" size="sm" class="-my-1" @click="emit('retry')">
        {{ t('common.tryAgain') }}
      </BaseButton>
    </p>
    <span v-else-if="statsState === 'loading'" class="sr-only">{{
      t('vehicles.loadingTotals')
    }}</span>
  </section>
</template>

<style scoped>
  /* Two columns, then all four in a row once each tile can be about 140 px wide. */
  .vehicle-tiles {
    container-type: inline-size;
  }
  .vehicle-tiles dl {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  @container (min-width: 600px) {
    .vehicle-tiles dl {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
</style>
