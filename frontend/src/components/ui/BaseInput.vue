<script setup>
  import { computed } from 'vue';

  defineOptions({ inheritAttrs: false });

  const props = defineProps({
    modelValue: { type: [String, Number], default: '' },
    label: { type: String, default: '' },
    type: { type: String, default: 'text' },
    id: { type: String, default: '' },
    hint: { type: String, default: '' },
    error: { type: String, default: '' },
  });
  const emit = defineEmits(['update:modelValue']);

  const autoId = `field-${++seq}`;
  const inputId = computed(() => props.id || autoId);
  const describedBy = computed(() =>
    props.error || props.hint ? `${inputId.value}-description` : undefined
  );
</script>

<script>
  // Shared by all instances: gives each field without an explicit id a unique one.
  let seq = 0;
</script>

<template>
  <div class="space-y-1.5">
    <label v-if="label" :for="inputId" class="block text-sm font-medium text-fg-secondary">
      {{ label }}
    </label>
    <div class="relative">
      <input
        v-bind="$attrs"
        :id="inputId"
        :type="type"
        :value="modelValue"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="describedBy"
        class="block h-10 w-full rounded border bg-field px-3 text-sm text-fg placeholder:text-faint transition-colors focus:outline-none focus:ring-1 disabled:cursor-not-allowed disabled:bg-raised disabled:text-muted"
        :class="[
          error
            ? 'border-danger focus:border-danger focus:ring-danger'
            : 'border-line-control focus:border-accent focus:ring-accent',
          $slots.trailing && 'pr-10',
        ]"
        @input="emit('update:modelValue', $event.target.value)"
      />
      <div v-if="$slots.trailing" class="absolute inset-y-0 right-0 flex items-center pr-2">
        <slot name="trailing" />
      </div>
    </div>
    <p
      v-if="error || hint"
      :id="describedBy"
      class="text-xs"
      :class="error ? 'text-danger' : 'text-subtle'"
    >
      {{ error || hint }}
    </p>
  </div>
</template>
