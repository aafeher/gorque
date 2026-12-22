import { useRoute, useRouter } from 'vue-router';

// Phone: from an item (?route=…, ?vehicle=…) back to the list of the same page. When the
// list is the page before, step back in history, so Forward opens the item again;
// otherwise (a shared link) go to the list. Call it from a component's setup.
export function useBackToList(param) {
  const route = useRoute();
  const router = useRouter();
  return () => {
    const previous = router.options.history.state?.back;
    const [path, search = ''] = typeof previous === 'string' ? previous.split('?') : [];
    if (path === route.path && !new URLSearchParams(search).get(param)) router.back();
    else router.push({ query: { ...route.query, [param]: undefined } });
  };
}
