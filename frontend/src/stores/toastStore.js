import { defineStore } from 'pinia';
import { ref } from 'vue';

// Short notes in a corner of the screen (7.1): { id, tone, message, action }. tone: info,
// success, warning or danger; action: { label, run }. message and label: words, a message
// key or a function that makes the words (i18n say), so they follow a language switch. They go by themselves after
// `timeout` ms (0: they stay until dismissed); the time stands still while the pointer or
// the focus is on them. Showing one with the id of one on screen replaces it.
const MAX_SHOWN = 3;

export const useToastStore = defineStore('toast', () => {
  const toasts = ref([]);
  const timers = new Map(); // id -> { handle, left, started }
  let serial = 0;
  let paused = false;

  function start(id, ms) {
    clearTimeout(timers.get(id)?.handle);
    if (!ms) return timers.delete(id);
    const timer = { left: ms, started: Date.now(), handle: 0 };
    if (!paused) timer.handle = setTimeout(() => dismiss(id), ms);
    timers.set(id, timer);
  }

  function show({ id, tone = 'info', message, action = null, timeout = 6000 }) {
    const key = id ?? `toast-${++serial}`;
    const toast = { id: key, tone, message, action, serial: ++serial };
    const i = toasts.value.findIndex((t) => t.id === key);
    if (i >= 0) toasts.value.splice(i, 1, toast);
    else toasts.value.push(toast);
    while (toasts.value.length > MAX_SHOWN) dismiss(toasts.value[0].id);
    start(key, timeout);
    return key;
  }

  function dismiss(id) {
    clearTimeout(timers.get(id)?.handle);
    timers.delete(id);
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }

  function run(toast) {
    dismiss(toast.id);
    toast.action?.run();
  }

  function pause() {
    if (paused) return;
    paused = true;
    const now = Date.now();
    for (const timer of timers.values()) {
      clearTimeout(timer.handle);
      timer.left = Math.max(1000, timer.left - (now - timer.started));
    }
  }
  function resume() {
    if (!paused) return;
    paused = false;
    for (const [id, timer] of timers) start(id, timer.left);
  }

  return { toasts, show, dismiss, run, pause, resume };
});
