<script setup>
  // A value to type into another app (R15: the Torque upload settings), with a Copy button
  // that says when it worked. A click on the value selects all of it. Without the clipboard
  // API (a site not on https) it copies through a selection; if that fails too, it says so.
  import { onBeforeUnmount, ref } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { Check, Copy } from '@lucide/vue';

  const props = defineProps({
    id: { type: String, required: true },
    label: { type: String, required: true },
    value: { type: String, required: true },
  });
  const { t } = useI18n();

  const state = ref('idle'); // idle | copied | failed
  let timer = 0;
  onBeforeUnmount(() => clearTimeout(timer));

  function copyBySelection(text) {
    const back = document.activeElement;
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(area);
    area.select();
    let done = false;
    try {
      done = document.execCommand('copy');
    } catch {
      done = false;
    }
    area.remove();
    back?.focus?.();
    return done;
  }

  async function copy() {
    let done = false;
    try {
      await navigator.clipboard.writeText(props.value);
      done = true;
    } catch {
      done = copyBySelection(props.value);
    }
    state.value = done ? 'copied' : 'failed';
    clearTimeout(timer);
    timer = setTimeout(() => (state.value = 'idle'), done ? 2500 : 8000);
  }
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1.5" :data-copy-field="id">
    <span :id="`${id}-label`" class="text-sm font-medium text-fg-secondary">{{ label }}</span>
    <div
      class="flex h-[42px] items-center gap-2 rounded border border-line-control bg-field pl-3 pr-1"
    >
      <span
        :id="id"
        :aria-labelledby="`${id}-label`"
        :title="value"
        class="min-w-0 flex-1 select-all truncate font-mono text-[13px] text-fg"
      >
        {{ value }}
      </span>
      <button
        type="button"
        :aria-label="t('settings.torque.copyLabel', { what: label })"
        class="flex h-[34px] flex-none items-center gap-1.5 rounded-[3px] border border-line bg-raised px-2.5 text-xs text-fg transition-colors hover:bg-raised-hover"
        @click="copy"
      >
        <Check v-if="state === 'copied'" class="h-3.5 w-3.5 text-accent" aria-hidden="true" />
        <Copy v-else class="h-3.5 w-3.5" aria-hidden="true" />
        {{ state === 'copied' ? t('settings.torque.copied') : t('settings.torque.copy') }}
      </button>
    </div>
    <p role="status" :class="state === 'failed' ? 'text-xs text-danger' : 'sr-only'">
      {{
        state === 'copied'
          ? t('settings.torque.copied')
          : state === 'failed'
            ? t('settings.torque.copyFailed')
            : ''
      }}
    </p>
  </div>
</template>
