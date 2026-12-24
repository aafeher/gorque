<script setup>
  // The routes' figures next to each other (R17): one tile a figure, each route's value
  // under its letter, the best ones bold, and in a line what they say together.
  import { useI18n } from 'vue-i18n';
  import BaseSkeleton from '../ui/BaseSkeleton.vue';
  import RouteBadge from './RouteBadge.vue';

  defineProps({
    // compareTiles()
    tiles: { type: Array, required: true },
    // The figures are on their way.
    loading: { type: Boolean, default: false },
  });
  const { t } = useI18n();
  // Revs run to four digits ("2,449"): a wider placeholder, so the values wrap as they will.
  const WIDE = new Set(['max-rpm']);
</script>

<template>
  <dl
    class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6"
    :aria-label="t('compare.figures')"
    :aria-busy="loading ? 'true' : undefined"
  >
    <div
      v-for="tile in tiles"
      :key="tile.id"
      class="flex flex-col gap-1.5 rounded-[5px] border border-line bg-surface px-3.5 py-3"
      :data-compare-tile="tile.id"
    >
      <dt class="flex items-baseline justify-between gap-2 text-xs text-muted">
        <span>{{ tile.label }}</span>
        <span class="font-mono">{{ tile.unit }}</span>
      </dt>
      <dd class="flex flex-wrap gap-x-3 gap-y-1">
        <span
          v-for="value in tile.values"
          :key="value.letter"
          class="inline-flex items-center gap-1.5 whitespace-nowrap"
          :data-compare-value="value.letter"
        >
          <RouteBadge :letter="value.letter" small />
          <!-- a value's line height, so the tile keeps its height when the values come -->
          <span v-if="loading && value.text === null" class="flex h-6 items-center">
            <BaseSkeleton class="h-4" :class="WIDE.has(tile.id) ? 'w-10' : 'w-8'" />
          </span>
          <span
            v-else
            class="font-mono text-[17px] leading-6"
            :class="
              value.text === null
                ? 'text-faint'
                : value.best
                  ? 'font-bold text-fg'
                  : tile.caption?.kind === 'best'
                    ? 'font-medium text-muted'
                    : 'font-medium text-fg'
            "
            >{{ value.text ?? '—' }}</span
          >
        </span>
      </dd>
      <dd class="min-h-[16px] text-xs text-muted" data-compare-caption>
        {{ tile.caption?.text || '' }}
      </dd>
    </div>
  </dl>
</template>
