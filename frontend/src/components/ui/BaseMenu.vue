<script setup>
  // A popover menu: a trigger and a panel of items (role menuitem or menuitemradio).
  // Opening focuses the checked item, or the first one; the arrow keys, Home and End move
  // between items; Escape closes and returns focus to the trigger; Tab, a click outside
  // and a route change close it.
  import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
  import { useRoute } from 'vue-router';

  const props = defineProps({
    // Accessible name of the menu.
    label: { type: String, required: true },
    // right: beside the rail, growing upwards from the trigger's bottom edge; down: under it.
    placement: { type: String, default: 'down', validator: (v) => ['right', 'down'].includes(v) },
    // Down: the panel's edge in line with the trigger's: end (right edges), start (left
    // edges), or auto (start, unless the panel would leave the window on the right).
    align: { type: String, default: 'end', validator: (v) => ['end', 'start', 'auto'].includes(v) },
    // Width and offset of the panel, e.g. 'w-64 ml-[22px]'.
    panelClass: { type: String, default: '' },
    // The item focused on opening: the checked one (a menu of choices, like the theme) or the
    // first (a menu of actions with a choice among them, like the account's language).
    initialFocus: {
      type: String,
      default: 'checked',
      validator: (v) => ['checked', 'first'].includes(v),
    },
  });

  const open = ref(false);
  const root = ref(null);
  const panel = ref(null);
  const route = useRoute();
  const side = ref(props.align === 'start' ? 'start' : 'end');

  const items = () => [...(panel.value?.querySelectorAll('[role^="menuitem"]') || [])];
  const triggerEl = () => root.value?.querySelector('[aria-haspopup="menu"]');

  async function show() {
    if (props.align === 'auto') side.value = 'start';
    open.value = true;
    await nextTick();
    if (props.align === 'auto' && panel.value) {
      const left = triggerEl()?.getBoundingClientRect().left ?? 0;
      if (left + panel.value.offsetWidth > window.innerWidth - 8) side.value = 'end';
    }
    const list = items();
    const checked =
      props.initialFocus === 'checked' &&
      list.find((item) => item.getAttribute('aria-checked') === 'true');
    (checked || list[0])?.focus();
  }

  function close({ focusTrigger = false } = {}) {
    open.value = false;
    if (focusTrigger) triggerEl()?.focus();
  }

  // Spread onto the trigger element; the menu finds it again by aria-haspopup.
  const triggerAttrs = computed(() => ({
    'aria-haspopup': 'menu',
    'aria-expanded': open.value,
    onClick: () => (open.value ? close() : show()),
  }));

  function onKeydown(event) {
    const list = items();
    const index = list.indexOf(document.activeElement);
    const moveTo = (i) => {
      event.preventDefault();
      list[(i + list.length) % list.length]?.focus();
    };
    if (event.key === 'Escape') {
      event.preventDefault();
      close({ focusTrigger: true });
    } else if (event.key === 'ArrowDown') moveTo(index + 1);
    else if (event.key === 'ArrowUp') moveTo(index - 1);
    else if (event.key === 'Home') moveTo(0);
    else if (event.key === 'End') moveTo(list.length - 1);
    else if (event.key === 'Tab') close();
  }

  function onDocumentPointer(event) {
    if (root.value && !root.value.contains(event.target)) close();
  }

  watch(open, (isOpen) => {
    if (isOpen) document.addEventListener('pointerdown', onDocumentPointer);
    else document.removeEventListener('pointerdown', onDocumentPointer);
  });
  watch(
    () => route.fullPath,
    () => close()
  );
  onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointer));
</script>

<template>
  <div ref="root" class="relative">
    <slot name="trigger" :attrs="triggerAttrs" :open="open" />
    <Transition name="gq-menu">
      <div
        v-if="open"
        ref="panel"
        role="menu"
        :aria-label="label"
        class="absolute z-50 rounded-lg border border-line bg-surface py-1 shadow-lg"
        :class="[
          placement === 'right'
            ? 'bottom-0 left-full'
            : ['top-full mt-2', side === 'start' ? 'left-0' : 'right-0'],
          panelClass,
        ]"
        @keydown="onKeydown"
      >
        <slot :close="close" />
      </div>
    </Transition>
  </div>
</template>
