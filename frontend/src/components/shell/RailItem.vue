<script setup>
  // One 44 px icon button of the navigation rail. The label is the accessible name and
  // shows as a tooltip on hover and keyboard focus (the rail has no visible labels).
  // Other attributes go to the button, so it can be a menu trigger (aria-haspopup,
  // aria-expanded); while its menu is open the tooltip stays hidden.
  defineOptions({ inheritAttrs: false });
  defineProps({
    icon: { type: [Object, Function], required: true },
    label: { type: String, required: true },
    // A route to link to; without it the item is a button and emits click.
    to: { type: [String, Object], default: null },
    // A keyboard shortcut shown in the tooltip, e.g. "Ctrl K".
    shortcut: { type: String, default: '' },
  });
  defineEmits(['click']);

  const base =
    'peer flex h-11 w-11 items-center justify-center rounded transition-colors focus-visible:outline-offset-0';
</script>

<template>
  <div class="group relative">
    <router-link v-if="to" v-slot="{ href, navigate, isActive }" :to="to" custom>
      <a
        :href="href"
        :aria-label="label"
        :aria-current="isActive ? 'page' : undefined"
        :class="[
          base,
          isActive ? 'bg-raised text-accent' : 'text-subtle hover:bg-raised hover:text-fg',
        ]"
        @click="navigate"
      >
        <component :is="icon" class="h-5 w-5" aria-hidden="true" />
      </a>
    </router-link>
    <button
      v-else
      v-bind="$attrs"
      type="button"
      :aria-label="label"
      :class="[
        base,
        $attrs['aria-expanded'] ? 'bg-raised text-fg' : 'text-subtle hover:bg-raised hover:text-fg',
      ]"
      @click="$emit('click')"
    >
      <component :is="icon" class="h-5 w-5" aria-hidden="true" />
    </button>
    <span
      v-if="!$attrs['aria-expanded']"
      class="pointer-events-none absolute left-full top-1/2 z-50 ml-[18px] -translate-y-1/2 whitespace-nowrap rounded border border-line bg-raised px-2 py-1 text-xs font-medium text-fg opacity-0 shadow-lg transition-opacity group-hover:opacity-100 peer-focus-visible:opacity-100"
      aria-hidden="true"
    >
      {{ label
      }}<kbd
        v-if="shortcut"
        class="ml-2 rounded-sm border border-line-strong px-1 font-mono text-[10px] text-subtle"
        >{{ shortcut }}</kbd
      >
    </span>
  </div>
</template>
