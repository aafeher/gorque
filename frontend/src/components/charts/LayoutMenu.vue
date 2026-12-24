<script setup>
  // "Layout: Driving ▾" (R9b): the ready-made layouts, and the custom one once there is one.
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { Check, ChevronDown } from '@lucide/vue';
  import { useLayoutStore } from '@/stores/layoutStore';
  import { PRESET_IDS } from './layouts';
  import BaseMenu from '../ui/BaseMenu.vue';

  const emit = defineEmits(['chosen']);
  const { t } = useI18n();
  const layout = useLayoutStore();

  const choices = computed(() => [...PRESET_IDS, ...(layout.custom ? ['custom'] : [])]);
  const name = (id) => t(`chart.layout.${id}`);

  function choose(id, close) {
    close({ focusTrigger: true });
    if (id === layout.current) return;
    layout.choose(id);
    emit('chosen', id);
  }
</script>

<template>
  <BaseMenu :label="t('chart.layout.label')" panel-class="w-72">
    <template #trigger="{ attrs }">
      <button
        v-bind="attrs"
        type="button"
        class="flex h-8 items-center gap-1.5 rounded border border-line-strong bg-raised px-2 text-[13px] text-fg transition-colors hover:bg-raised-hover sm:px-2.5"
        data-layout-menu
      >
        {{ t('chart.layout.button', { name: name(layout.current) }) }}
        <ChevronDown class="h-3.5 w-3.5 text-muted" aria-hidden="true" />
      </button>
    </template>
    <template #default="{ close }">
      <button
        v-for="id in choices"
        :key="id"
        type="button"
        role="menuitemradio"
        :aria-checked="layout.current === id"
        class="flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-raised hover:text-fg focus:bg-raised focus:text-fg focus:outline-none"
        :class="layout.current === id ? 'text-fg' : 'text-fg-secondary'"
        :data-layout="id"
        @click="choose(id, close)"
      >
        <span class="min-w-0 flex-1">
          {{ name(id) }}
          <span class="block text-xs text-subtle">{{ t(`chart.layout.${id}Text`) }}</span>
        </span>
        <Check
          v-if="layout.current === id"
          class="mt-0.5 h-4 w-4 shrink-0 text-accent"
          aria-hidden="true"
        />
      </button>
    </template>
  </BaseMenu>
</template>
