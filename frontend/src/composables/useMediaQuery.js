import { onBeforeUnmount, ref } from 'vue';

// A ref that follows a CSS media query, e.g. useMediaQuery('(min-width: 1024px)').
// Call it from a component's setup; the listener goes with the component.
export function useMediaQuery(query) {
  const list = window.matchMedia(query);
  const matches = ref(list.matches);
  const update = (event) => {
    matches.value = event.matches;
  };
  list.addEventListener('change', update);
  onBeforeUnmount(() => list.removeEventListener('change', update));
  return matches;
}
