<script setup>
  // A route's letter on its colour (R17): who is who in the tiles, on the map and in the
  // charts. The letter is the name; the colour only goes with it. The colours come straight
  // from their tokens (tokens.css, one set for each theme), as the map and charts read them.
  defineProps({
    letter: { type: String, required: true },
    small: { type: Boolean, default: false },
  });
  const colour = {
    a: 'bg-[rgb(var(--color-route-a))]',
    b: 'bg-[rgb(var(--color-route-b))]',
    c: 'bg-[rgb(var(--color-route-c))]',
    d: 'bg-[rgb(var(--color-route-d))]',
  };
</script>

<template>
  <span
    class="inline-flex flex-none items-center justify-center rounded-[3px] font-mono font-bold leading-none text-[rgb(var(--color-route-fg))]"
    :class="[colour[letter], small ? 'h-4 w-4 text-[10px]' : 'h-[22px] w-[22px] text-xs']"
    :data-route-badge="letter"
    >{{ letter.toUpperCase() }}</span
  >
</template>
