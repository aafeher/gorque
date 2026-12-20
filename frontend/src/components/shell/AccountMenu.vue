<script setup>
  import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
  import { useRoute } from 'vue-router';
  import { LogOut, User } from '@lucide/vue';

  const props = defineProps({
    user: { type: Object, default: null },
    // Where the menu opens: next to the rail (right; 22 px clears the rail edge by 8 px)
    // or under the mobile top bar (down).
    placement: { type: String, default: 'right', validator: (v) => ['right', 'down'].includes(v) },
  });
  const emit = defineEmits(['logout']);

  const open = ref(false);
  const root = ref(null);
  const trigger = ref(null);
  const menu = ref(null);
  const route = useRoute();
  const year = new Date().getFullYear();

  const initials = computed(() => {
    const name = props.user?.name?.trim();
    if (name) {
      return name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join('');
    }
    return (props.user?.email?.[0] || '?').toUpperCase();
  });

  const items = () => [...(menu.value?.querySelectorAll('[role="menuitem"]') || [])];

  async function show() {
    open.value = true;
    await nextTick();
    items()[0]?.focus();
  }

  function hide({ focusTrigger = false } = {}) {
    open.value = false;
    if (focusTrigger) trigger.value?.focus();
  }

  function onKeydown(event) {
    const list = items();
    const index = list.indexOf(document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      hide({ focusTrigger: true });
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      list[(index + step + list.length) % list.length]?.focus();
    } else if (event.key === 'Tab') {
      hide();
    }
  }

  function onDocumentPointer(event) {
    if (root.value && !root.value.contains(event.target)) hide();
  }

  watch(open, (isOpen) => {
    if (isOpen) document.addEventListener('pointerdown', onDocumentPointer);
    else document.removeEventListener('pointerdown', onDocumentPointer);
  });
  watch(
    () => route.fullPath,
    () => hide()
  );
  onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointer));

  function signOut() {
    hide();
    emit('logout');
  }
</script>

<template>
  <div ref="root" class="relative">
    <button
      ref="trigger"
      type="button"
      class="flex h-9 w-9 items-center justify-center rounded-full border border-line-strong bg-raised text-xs font-semibold text-fg-secondary transition-colors hover:text-fg"
      aria-label="Account"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click="open ? hide() : show()"
    >
      {{ initials }}
    </button>

    <div
      v-if="open"
      ref="menu"
      role="menu"
      aria-label="Account"
      class="absolute z-50 w-64 rounded-lg border border-line bg-surface py-1 shadow-lg"
      :class="placement === 'right' ? 'bottom-0 left-full ml-[22px]' : 'right-0 top-full mt-2'"
      @keydown="onKeydown"
    >
      <div class="border-b border-line px-3 py-2">
        <p v-if="user?.name" class="truncate text-sm font-medium text-fg">{{ user.name }}</p>
        <p class="truncate text-sm text-subtle">{{ user?.email || '…' }}</p>
      </div>
      <div class="py-1">
        <router-link
          to="/profile"
          role="menuitem"
          class="flex items-center gap-2 px-3 py-2 text-sm text-fg-secondary hover:bg-raised hover:text-fg focus:bg-raised focus:text-fg focus:outline-none"
          @click="hide()"
        >
          <User class="h-4 w-4" aria-hidden="true" />
          Profile
        </router-link>
        <button
          type="button"
          role="menuitem"
          class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-fg-secondary hover:bg-raised hover:text-danger focus:bg-raised focus:text-danger focus:outline-none"
          @click="signOut"
        >
          <LogOut class="h-4 w-4" aria-hidden="true" />
          Logout
        </button>
      </div>
      <p class="border-t border-line px-3 py-2 text-xs text-subtle">
        gorque v0.1.0 · &copy; {{ year }} Ákos Fehér ·
        <a
          href="https://github.com/aafeher/gorque"
          class="text-accent hover:text-accent-hover"
          target="_blank"
          rel="noopener noreferrer"
          >GitHub</a
        >
        ·
        <a
          href="https://opensource.org/licenses/MIT"
          class="text-accent hover:text-accent-hover"
          target="_blank"
          rel="noopener noreferrer"
          >MIT</a
        >
      </p>
    </div>
  </div>
</template>
