<script setup>
  // A password field with a show/hide button. All other props and attributes go to BaseInput.
  import { ref } from 'vue';
  import { Eye, EyeOff } from '@lucide/vue';
  import BaseInput from './BaseInput.vue';

  defineOptions({ inheritAttrs: false });
  const model = defineModel({ type: String, default: '' });
  const visible = ref(false);
</script>

<template>
  <BaseInput v-bind="$attrs" v-model="model" :type="visible ? 'text' : 'password'">
    <template #trailing>
      <button
        type="button"
        class="flex h-8 w-8 items-center justify-center rounded text-subtle transition-colors hover:text-fg"
        :aria-label="visible ? 'Hide password' : 'Show password'"
        :aria-pressed="visible"
        :title="visible ? 'Hide password' : 'Show password'"
        @click="visible = !visible"
      >
        <EyeOff v-if="visible" class="h-[18px] w-[18px]" aria-hidden="true" />
        <Eye v-else class="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
    </template>
  </BaseInput>
</template>
