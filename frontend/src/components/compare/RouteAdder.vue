<script setup>
  // "Add route" (R17): the vehicle's routes to pick one more from. First the ones about as
  // long as the first route picked (the same drive on another day, likely), then all of them
  // by day; type to narrow them as in the route list. Routes picked already say under which
  // letter. The arrow keys and Enter pick, Escape closes.
  import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { Plus, Search } from '@lucide/vue';
  import { filterRoutes, groupByDay, routeFigures } from '../routes/routeFormat';
  import RouteBadge from './RouteBadge.vue';

  const props = defineProps({
    // Rows of toRoutes(), newest first.
    routes: { type: Array, required: true },
    // Their figures by id, or null while they load.
    stats: { type: Object, default: null },
    // The routes picked: [{ letter, id }].
    slots: { type: Array, required: true },
    // Routes about as long as the first one picked (similarRoutes()).
    similar: { type: Array, default: () => [] },
    // The first one's letter and length, for the group's name.
    similarTo: { type: Object, default: null },
    full: { type: Boolean, default: false },
  });
  const emit = defineEmits(['pick']);
  const { t } = useI18n();

  const open = ref(false);
  const query = ref('');
  const active = ref(0);
  const root = ref(null);
  const input = ref(null);
  const panel = ref(null);
  const side = ref('start');
  const listId = 'compare-route-picker';

  const letterOf = (id) => props.slots.find((slot) => slot.id === id)?.letter || null;
  const figuresOf = (route) => routeFigures(route, props.stats?.[route.id], 60);

  // The groups as shown, and every option in them in order, for the keys.
  const groups = computed(() => {
    const found = filterRoutes(props.routes, query.value);
    const days = groupByDay(found).map((group) => ({
      id: group.day,
      label: group.label,
      routes: group.routes,
      withDay: false,
    }));
    if (query.value.trim() || !props.similar.length) return days;
    return [
      {
        id: 'similar',
        label: t('compare.similar', props.similarTo),
        routes: props.similar,
        withDay: true,
      },
      ...days,
    ];
  });
  const options = computed(() =>
    groups.value.flatMap((group) =>
      group.routes.map((route) => ({ key: `${group.id}-${route.id}`, route, group }))
    )
  );
  const indexOf = (key) => options.value.findIndex((option) => option.key === key);
  watch(options, () => {
    active.value = Math.min(active.value, Math.max(0, options.value.length - 1));
  });
  const optionId = (i) => `${listId}-${i}`;

  async function show() {
    if (props.full) return;
    query.value = '';
    active.value = 0;
    side.value = 'start';
    open.value = true;
    await nextTick();
    const left = root.value?.getBoundingClientRect().left ?? 0;
    if (panel.value && left + panel.value.offsetWidth > window.innerWidth - 8) side.value = 'end';
    input.value?.focus();
  }
  function close({ focusButton = false } = {}) {
    open.value = false;
    if (focusButton) root.value?.querySelector('[data-add-route]')?.focus();
  }
  function pick(option) {
    if (!option || letterOf(option.route.id)) return;
    close();
    emit('pick', option.route.id);
  }

  function scrollActive() {
    nextTick(() =>
      document.getElementById(optionId(active.value))?.scrollIntoView({ block: 'nearest' })
    );
  }
  function onKeydown(event) {
    const last = options.value.length - 1;
    const moves = {
      ArrowDown: (i) => (i + 1) % (last + 1),
      ArrowUp: (i) => (i - 1 + last + 1) % (last + 1),
      Home: () => 0,
      End: () => last,
    };
    if (event.key in moves && !(event.key in { Home: 1, End: 1 } && query.value)) {
      event.preventDefault();
      if (last < 0) return;
      active.value = moves[event.key](active.value);
      scrollActive();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      pick(options.value[active.value]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close({ focusButton: true });
    } else if (event.key === 'Tab') {
      close();
    }
  }

  function onDocumentPointer(event) {
    if (root.value && !root.value.contains(event.target)) close();
  }
  watch(open, (isOpen) => {
    if (isOpen) document.addEventListener('pointerdown', onDocumentPointer);
    else document.removeEventListener('pointerdown', onDocumentPointer);
  });
  onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointer));

  defineExpose({ show });
</script>

<template>
  <div ref="root" class="relative">
    <button
      type="button"
      class="flex h-10 items-center gap-1.5 rounded border border-dashed border-line-strong px-3 text-sm text-fg-secondary transition-colors hover:border-line-control hover:text-fg disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line-strong disabled:hover:text-fg-secondary"
      aria-haspopup="dialog"
      :aria-expanded="open"
      :disabled="full"
      data-add-route
      @click="open ? close() : show()"
    >
      <Plus class="h-4 w-4" aria-hidden="true" />
      {{ t('compare.add') }}
    </button>

    <Transition name="gq-menu">
      <div
        v-if="open"
        ref="panel"
        role="dialog"
        :aria-label="t('compare.picker')"
        class="absolute top-full z-50 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] rounded-lg border border-line bg-surface shadow-lg"
        :class="side === 'start' ? 'left-0' : 'right-0'"
        data-route-adder
      >
        <div class="relative border-b border-line p-2">
          <Search
            class="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle"
            aria-hidden="true"
          />
          <input
            ref="input"
            v-model="query"
            type="text"
            role="combobox"
            aria-autocomplete="list"
            :aria-expanded="true"
            :aria-controls="listId"
            :aria-activedescendant="options.length ? optionId(active) : undefined"
            :aria-label="t('compare.search')"
            :placeholder="t('compare.search')"
            autocomplete="off"
            spellcheck="false"
            class="h-9 w-full rounded border border-line-control bg-field pl-8 pr-2 text-sm text-fg placeholder:text-faint focus:border-accent focus:outline-none"
            @keydown="onKeydown"
          />
        </div>
        <div
          :id="listId"
          role="listbox"
          :aria-label="t('compare.picker')"
          class="max-h-80 overflow-y-auto py-1"
        >
          <div
            v-for="group in groups"
            :key="group.id"
            role="group"
            :aria-labelledby="`${listId}-${group.id}`"
            :data-adder-group="group.id"
          >
            <div
              :id="`${listId}-${group.id}`"
              role="presentation"
              class="px-3 pb-1 pt-2.5 font-mono text-[11px] uppercase tracking-wide text-subtle"
            >
              {{ group.label }}
            </div>
            <div
              v-for="route in group.routes"
              :id="optionId(indexOf(`${group.id}-${route.id}`))"
              :key="route.id"
              role="option"
              :aria-selected="indexOf(`${group.id}-${route.id}`) === active"
              :aria-disabled="letterOf(route.id) ? 'true' : undefined"
              :aria-label="
                letterOf(route.id)
                  ? t('compare.pickedAs', {
                      route: figuresOf(route).spoken,
                      letter: letterOf(route.id).toUpperCase(),
                    })
                  : figuresOf(route).spoken
              "
              class="flex cursor-pointer items-center gap-2.5 px-3 py-2"
              :class="[
                indexOf(`${group.id}-${route.id}`) === active ? 'bg-raised' : '',
                letterOf(route.id) ? 'cursor-default' : '',
              ]"
              :data-adder-route="route.id"
              @pointermove="active = indexOf(`${group.id}-${route.id}`)"
              @click="pick(options[indexOf(`${group.id}-${route.id}`)])"
            >
              <span class="min-w-0 flex-1">
                <span class="flex items-baseline gap-2">
                  <span
                    class="flex-1 font-mono text-sm"
                    :class="
                      letterOf(route.id)
                        ? 'text-subtle'
                        : route.short
                          ? 'text-subtle'
                          : 'font-medium text-fg-secondary'
                    "
                    >{{ route.range }}</span
                  >
                  <span
                    v-if="figuresOf(route).distance"
                    class="font-mono text-[13px] text-fg-secondary"
                    >{{ figuresOf(route).distance }}</span
                  >
                </span>
                <span class="block truncate text-xs text-subtle">
                  {{
                    [group.withDay && route.dayLabel, figuresOf(route).detail]
                      .filter(Boolean)
                      .join(' · ')
                  }}
                </span>
              </span>
              <RouteBadge v-if="letterOf(route.id)" :letter="letterOf(route.id)" small />
            </div>
          </div>
          <p v-if="!options.length" class="px-3 py-3 text-sm text-subtle">
            {{ routes.length ? t('compare.none', { query: query.trim() }) : t('compare.noRoutes') }}
          </p>
        </div>
      </div>
    </Transition>
  </div>
</template>
