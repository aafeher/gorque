<script setup>
  // The theme switch: a menu with Light, Dark and System. In the rail the trigger is a rail
  // item with a tooltip; in the top bar it is a plain icon button.
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { Check, Monitor, Moon, Sun } from '@lucide/vue';
  import { useTheme } from '@/composables/useTheme';
  import BaseMenu from '../ui/BaseMenu.vue';
  import RailItem from './RailItem.vue';

  defineProps({
    placement: { type: String, default: 'down', validator: (v) => ['right', 'down'].includes(v) },
  });

  const { mode, systemDark, setMode } = useTheme();
  const { t } = useI18n();

  const options = [
    { value: 'light', icon: Sun },
    { value: 'dark', icon: Moon },
    { value: 'system', icon: Monitor },
  ];
  const current = computed(() => options.find((o) => o.value === mode.value) || options[1]);
  const triggerLabel = computed(() =>
    t('theme.current', { mode: t(`theme.${current.value.value}`) })
  );

  function choose(value, close) {
    setMode(value);
    close({ focusTrigger: true });
  }
</script>

<template>
  <BaseMenu
    :label="t('theme.label')"
    :placement="placement"
    :panel-class="placement === 'right' ? 'w-48 ml-[18px]' : 'w-48'"
  >
    <template #trigger="{ attrs }">
      <RailItem
        v-if="placement === 'right'"
        v-bind="attrs"
        :icon="current.icon"
        :label="triggerLabel"
      />
      <button
        v-else
        v-bind="attrs"
        type="button"
        class="flex h-9 w-9 items-center justify-center rounded text-subtle transition-colors hover:bg-raised hover:text-fg"
        :aria-label="triggerLabel"
        :title="triggerLabel"
      >
        <component :is="current.icon" class="h-5 w-5" aria-hidden="true" />
      </button>
    </template>

    <template #default="{ close }">
      <p class="px-3 pb-1 pt-1.5 text-xs font-medium text-subtle" aria-hidden="true">
        {{ t('theme.label') }}
      </p>
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        role="menuitemradio"
        :aria-checked="mode === option.value"
        class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-raised hover:text-fg focus:bg-raised focus:text-fg focus:outline-none"
        :class="mode === option.value ? 'text-fg' : 'text-fg-secondary'"
        @click="choose(option.value, close)"
      >
        <component :is="option.icon" class="h-4 w-4" aria-hidden="true" />
        <span class="flex-1">
          {{ t(`theme.${option.value}`) }}
          <span v-if="option.value === 'system'" class="text-subtle">
            · {{ t(`theme.systemNow.${systemDark ? 'dark' : 'light'}`) }}
          </span>
        </span>
        <Check v-if="mode === option.value" class="h-4 w-4 text-accent" aria-hidden="true" />
      </button>
    </template>
  </BaseMenu>
</template>
