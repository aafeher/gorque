<script setup>
  // A form's outline while its data loads (13.3): the fields in the form's own columns (the
  // same flex basis, so they wrap the same way), each with its label, box and hint lines,
  // then the button row. The page below then stays put when the form comes.
  import BaseSkeleton from '../ui/BaseSkeleton.vue';

  defineProps({
    // Rows of fields, as the form has them: for each field the number of its hint lines;
    // null for the form's empty column (shown from sm up, as in PasswordForm).
    rows: { type: Array, required: true },
  });
</script>

<template>
  <div class="flex flex-col gap-3.5" aria-hidden="true">
    <div v-for="(row, r) in rows" :key="r" class="flex flex-wrap gap-3.5">
      <template v-for="(hints, f) in row" :key="f">
        <div v-if="hints === null" class="hidden flex-[1_1_240px] sm:block" />
        <div v-else class="min-w-0 flex-[1_1_240px] space-y-1.5">
          <!-- a label's line (text-sm), the box, the hint's lines (text-xs) -->
          <div class="flex h-5 items-center"><BaseSkeleton class="h-3.5 w-24" /></div>
          <BaseSkeleton class="h-10 w-full" />
          <div
            v-if="hints"
            class="flex flex-col justify-around"
            :style="{ height: `${hints * 16}px` }"
          >
            <BaseSkeleton
              v-for="n in hints"
              :key="n"
              class="h-2.5"
              :class="n === hints ? 'w-2/3' : 'w-full'"
            />
          </div>
        </div>
      </template>
    </div>
    <div class="flex justify-end border-t border-line pt-3.5">
      <BaseSkeleton class="h-10 w-32" />
    </div>
  </div>
</template>
