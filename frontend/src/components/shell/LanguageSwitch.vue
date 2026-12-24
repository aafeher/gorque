<script setup>
  // The language switch (9.1): a segmented control as on the sign-in design (R12, "EN | HU")
  // and the settings design (R15, "English | Magyar"). Pressed button = the language on show.
  import { useI18n } from 'vue-i18n';
  import { LOCALES, locale, setLocale } from '@/i18n/locale';

  defineProps({
    // short: "EN" / "HU" (the sign-in pages); long: each language by its own name.
    variant: { type: String, default: 'short', validator: (v) => ['short', 'long'].includes(v) },
  });

  // change: a language was picked (not the one on show), for a page that confirms it.
  const emit = defineEmits(['change']);
  const { t } = useI18n();

  function choose(code) {
    if (code === locale.value) return;
    setLocale(code);
    emit('change', code);
  }
</script>

<template>
  <div
    role="group"
    :aria-label="t('language.label')"
    class="inline-flex gap-0.5 rounded border border-line-strong bg-rail p-[3px]"
  >
    <!-- Each button is named in its own language ("HU, Magyar"), and keeps the letters it
         shows in its name, so "click HU" works for voice control too. -->
    <button
      v-for="code in LOCALES"
      :key="code"
      type="button"
      :lang="code"
      :aria-pressed="locale === code"
      :data-locale="code"
      class="rounded-[3px] px-2.5 text-xs transition-colors"
      :class="[
        variant === 'short' ? 'h-[30px]' : 'h-[34px] px-3.5 text-[13px]',
        locale === code
          ? 'bg-line font-semibold text-fg'
          : 'font-medium text-fg-secondary hover:bg-raised hover:text-fg',
      ]"
      @click="choose(code)"
    >
      <template v-if="variant === 'short'">
        {{ code.toUpperCase() }}<span class="sr-only">, {{ t(`language.${code}`) }}</span>
      </template>
      <template v-else>{{ t(`language.${code}`) }}</template>
    </button>
  </div>
</template>
