<script setup>
  // Preferences (R15): language, theme and time format, each a segmented control that
  // applies at once, on this device, with a toast that says what changed (in the language
  // now on show). The default chart layout joins when chart layouts exist (11.2).
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { useTheme } from '@/composables/useTheme';
  import { hourClock, setHourClock } from '@/i18n/locale';
  import { useToastStore } from '@/stores/toastStore';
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
  </div>
</template>
