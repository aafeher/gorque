<script setup>
  // Where the toasts show: bottom right on wide screens; on a phone across the bottom, above
  // the tab bar (`lifted`). Read out politely as they come. A message or an action's label
  // can be a message key, or a function (see say in i18n): put into words here, so a toast
  // on show follows a language switch.
  import { useI18n } from 'vue-i18n';
  import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from '@lucide/vue';
  import { useToastStore } from '@/stores/toastStore';
  import { say } from '@/i18n';

  defineProps({
    lifted: { type: Boolean, default: false },
  });

  const { t } = useI18n();
  const store = useToastStore();
  const tones = {
    info: { icon: Info, class: 'text-subtle' },
    success: { icon: CircleCheck, class: 'text-success' },
    warning: { icon: TriangleAlert, class: 'text-warning' },
    danger: { icon: CircleAlert, class: 'text-danger' },
  };
</script>

<template>
  <div
    role="region"
    :aria-label="t('common.notifications')"
    aria-live="polite"
    class="pointer-events-none fixed inset-x-0 z-[80] flex flex-col items-center gap-2 px-3 md:inset-x-auto md:right-4 md:items-end md:px-0"
    :class="lifted ? 'bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4' : 'bottom-4'"
    @mouseenter="store.pause"
    @mouseleave="store.resume"
    @focusin="store.pause"
    @focusout="store.resume"
  >
    <TransitionGroup name="gq-toast">
      <div
        v-for="toast in store.toasts"
        :key="toast.id"
        class="pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-md border border-line-strong bg-surface py-2 pl-3 pr-1.5 text-sm text-fg shadow-lg"
        :data-toast="toast.id"
        :data-tone="toast.tone"
      >
        <component
          :is="tones[toast.tone].icon"
          class="mt-[3px] h-4 w-4 shrink-0"
          :class="tones[toast.tone].class"
          aria-hidden="true"
        />
        <p class="min-w-0 flex-1 py-px">{{ say(toast.message) }}</p>
        <button
          v-if="toast.action"
          type="button"
          class="-my-0.5 shrink-0 rounded px-2 py-1 text-sm font-medium text-accent hover:bg-raised"
          @click="store.run(toast)"
        >
          {{ say(toast.action.label) }}
        </button>
        <button
          type="button"
          class="-my-0.5 shrink-0 rounded p-1 text-subtle hover:bg-raised hover:text-fg"
          :aria-label="t('common.dismiss')"
          @click="store.dismiss(toast.id)"
        >
          <X class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
  .gq-toast-enter-active,
  .gq-toast-leave-active {
    transition:
      opacity 0.18s ease,
      transform 0.18s ease;
  }
  .gq-toast-enter-from,
  .gq-toast-leave-to {
    opacity: 0;
    transform: translateY(6px);
  }
  @media (prefers-reduced-motion: reduce) {
    .gq-toast-enter-active,
    .gq-toast-leave-active {
      transition: none;
    }
  }
</style>
