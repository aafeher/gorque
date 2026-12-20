<script setup>
  import { computed } from 'vue';
  import { LoaderCircle } from '@lucide/vue';

  const props = defineProps({
    variant: {
      type: String,
      default: 'primary',
      validator: (v) => ['primary', 'secondary', 'ghost', 'danger'].includes(v),
    },
    size: { type: String, default: 'md', validator: (v) => ['sm', 'md', 'lg'].includes(v) },
    type: { type: String, default: 'button' },
    // Renders a router-link styled as a button.
    to: { type: [String, Object], default: null },
    icon: { type: [Object, Function], default: null },
    loading: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false },
    block: { type: Boolean, default: false },
  });

  const variants = {
    primary: 'bg-accent text-accent-fg hover:bg-accent-hover',
    secondary: 'bg-raised text-fg border border-line hover:bg-raised-hover',
    ghost: 'text-fg-secondary hover:bg-raised hover:text-fg',
    danger: 'bg-danger/10 text-danger border border-danger/30 hover:bg-danger/20',
  };
  const sizes = {
    sm: 'h-8 px-3 text-sm font-medium gap-1.5',
    md: 'h-10 px-4 text-sm font-medium gap-2',
    lg: 'h-11 px-5 text-[15px] font-semibold gap-2',
  };

  const classes = computed(() => [
    'inline-flex items-center justify-center rounded whitespace-nowrap transition-colors',
    'disabled:opacity-50 disabled:cursor-not-allowed',
    variants[props.variant],
    sizes[props.size],
    props.block && 'w-full',
  ]);
</script>

<template>
  <router-link v-if="to" :to="to" :class="classes">
    <component :is="icon" v-if="icon" class="h-4 w-4 shrink-0" aria-hidden="true" />
    <slot />
  </router-link>
  <button
    v-else
    :type="type"
    :class="classes"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
  >
    <LoaderCircle v-if="loading" class="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
    <component :is="icon" v-else-if="icon" class="h-4 w-4 shrink-0" aria-hidden="true" />
    <slot />
  </button>
</template>
