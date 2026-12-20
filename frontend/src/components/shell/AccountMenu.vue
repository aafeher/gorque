<script setup>
  import { computed } from 'vue';
  import { LogOut, User } from '@lucide/vue';
  import BaseMenu from '../ui/BaseMenu.vue';

  const props = defineProps({
    user: { type: Object, default: null },
    // Where the menu opens: next to the rail (right; 22 px clears the rail edge by 8 px)
    // or under the mobile top bar (down).
    placement: { type: String, default: 'right', validator: (v) => ['right', 'down'].includes(v) },
  });
  const emit = defineEmits(['logout']);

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

  function signOut(close) {
    close();
    emit('logout');
  }
</script>

<template>
  <BaseMenu
    label="Account"
    :placement="placement"
    :panel-class="placement === 'right' ? 'w-64 ml-[22px]' : 'w-64'"
  >
    <template #trigger="{ attrs }">
      <button
        v-bind="attrs"
        type="button"
        class="flex h-9 w-9 items-center justify-center rounded-full border border-line-strong bg-raised text-xs font-semibold text-fg-secondary transition-colors hover:text-fg"
        aria-label="Account"
      >
        {{ initials }}
      </button>
    </template>

    <template #default="{ close }">
      <div class="border-b border-line px-3 py-2">
        <p v-if="user?.name" class="truncate text-sm font-medium text-fg">{{ user.name }}</p>
        <p class="truncate text-sm text-subtle">{{ user?.email || '…' }}</p>
      </div>
      <div class="py-1">
        <router-link
          to="/profile"
          role="menuitem"
          class="flex items-center gap-2 px-3 py-2 text-sm text-fg-secondary hover:bg-raised hover:text-fg focus:bg-raised focus:text-fg focus:outline-none"
          @click="close()"
        >
          <User class="h-4 w-4" aria-hidden="true" />
          Profile
        </router-link>
        <button
          type="button"
          role="menuitem"
          class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-fg-secondary hover:bg-raised hover:text-danger focus:bg-raised focus:text-danger focus:outline-none"
          @click="signOut(close)"
        >
          <LogOut class="h-4 w-4" aria-hidden="true" />
          Sign out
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
    </template>
  </BaseMenu>
</template>
