<script setup>
  // Preferences (R15): language, theme and time format, each a segmented control, and the
  // chart layout a new route opens with (11.2), a list. Each applies at once, on this device,
  // with a toast that says what changed (in the language now on show).
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { ChevronDown } from '@lucide/vue';
  import { useTheme } from '@/composables/useTheme';
  import { hourClock, setHourClock } from '@/i18n/locale';
  import { useToastStore } from '@/stores/toastStore';
  import { DEFAULT_CHOICES, useLayoutStore } from '@/stores/layoutStore';
  import LanguageSwitch from '../shell/LanguageSwitch.vue';
  import BaseSegmented from '../ui/BaseSegmented.vue';

  const { t } = useI18n();
  const toasts = useToastStore();
  const { mode, setMode } = useTheme();

  const confirm = (message) =>
    toasts.show({ id: 'preference', tone: 'success', timeout: 3000, message });

  // As the design orders them: the system first.
  const themes = computed(() =>
    ['system', 'dark', 'light'].map((value) => ({ value, label: t(`theme.${value}`) }))
  );
  const clocks = computed(() =>
    ['24', '12'].map((value) => ({ value, label: t(`settings.preferences.h${value}`) }))
  );

  function onLanguage(code) {
    confirm(() => t('settings.preferences.languageSet', { name: t(`language.${code}`) }));
  }
  function onTheme(next) {
    setMode(next);
    confirm(() => t('theme.current', { mode: t(`theme.${next}`) }));
  }
  function onClock(next) {
    setHourClock(next);
    confirm(() =>
      t('settings.preferences.clockSet', { clock: t(`settings.preferences.h${next}`) })
    );
  }

  // The custom layout is there to pick once one exists (or when it is the choice already).
  const layout = useLayoutStore();
  const layoutName = (id) =>
    id === 'last' ? t('settings.preferences.layoutLast') : t(`chart.layout.${id}`);
  const layouts = computed(() =>
    DEFAULT_CHOICES.filter(
      (id) => id !== 'custom' || layout.custom || layout.preference === 'custom'
    ).map((value) => ({ value, label: layoutName(value) }))
  );
  function onLayout(event) {
    const next = event.target.value;
    layout.setPreference(next);
    confirm(() =>
      next === 'last'
        ? t('settings.preferences.layoutSetLast')
        : t('settings.preferences.layoutSet', { name: layoutName(next) })
    );
  }

  const rows = 'flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line py-3.5';
</script>

<template>
  <div class="-mb-3.5">
    <div :class="rows" data-preference="language">
      <div class="min-w-0 flex-[1_1_240px]">
        <p class="font-medium text-fg">{{ t('language.label') }}</p>
        <p class="text-[13px] text-muted">{{ t('settings.preferences.languageHint') }}</p>
      </div>
      <LanguageSwitch variant="long" @change="onLanguage" />
    </div>
    <div :class="rows" data-preference="theme">
      <div class="min-w-0 flex-[1_1_240px]">
        <p class="font-medium text-fg">{{ t('theme.label') }}</p>
        <p class="text-[13px] text-muted">{{ t('settings.preferences.themeHint') }}</p>
      </div>
      <BaseSegmented
        :label="t('theme.label')"
        :options="themes"
        :model-value="mode"
        @update:model-value="onTheme"
      />
    </div>
    <div :class="rows" data-preference="clock">
      <div class="min-w-0 flex-[1_1_240px]">
        <p class="font-medium text-fg">{{ t('settings.preferences.clock') }}</p>
        <p class="text-[13px] text-muted">{{ t('settings.preferences.clockHint') }}</p>
      </div>
      <BaseSegmented
        :label="t('settings.preferences.clock')"
        :options="clocks"
        :model-value="hourClock"
        @update:model-value="onClock"
      />
    </div>
    <div :class="rows" data-preference="layout">
      <div class="min-w-0 flex-[1_1_240px]">
        <label for="preference-layout" class="block font-medium text-fg">{{
          t('settings.preferences.layout')
        }}</label>
        <p id="preference-layout-hint" class="text-[13px] text-muted">
          {{ t('settings.preferences.layoutHint') }}
        </p>
      </div>
      <div class="relative">
        <select
          id="preference-layout"
          class="h-10 min-w-[160px] cursor-pointer appearance-none rounded border border-line-strong bg-raised pl-3 pr-9 text-sm text-fg transition-colors hover:bg-raised-hover"
          aria-describedby="preference-layout-hint"
          :value="layout.preference"
          @change="onLayout"
        >
          <option v-for="option in layouts" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
        <ChevronDown
          class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
      </div>
    </div>
  </div>
</template>
