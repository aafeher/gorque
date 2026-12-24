<script setup>
  // "+ metric" (R9b): the metrics with readings on this route, by name, to add to a chart.
  // One on another chart moves here; one the chart cannot take (a third unit, no colour
  // left) says why. Type to narrow the list; the arrow keys and Enter pick, Escape closes.
  import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { Plus, Search } from '@lucide/vue';

  const props = defineProps({
    panelId: { type: String, required: true },
    // The metrics to offer: [{ key, name, unit, n, refused }], n: the chart it is on now (or
    // null), refused: why this chart cannot take it (null when it can).
    options: { type: Array, required: true },
    compact: { type: Boolean, default: false },
    // The chart's number, for the button's name.
    n: { type: Number, required: true },
    // Elsewhere (the compare page): the button's words and name, and the empty list's.
    text: { type: String, default: null },
    buttonLabel: { type: String, default: null },
    emptyText: { type: String, default: null },
    // A plain accent button, as a section's action, instead of the chart's dashed one.
    plain: { type: Boolean, default: false },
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
  const listId = computed(() => `metric-picker-${props.panelId}`);

  // Every word of the query somewhere in the name or the unit, accents aside: "hut" finds
  // "Hűtővíz-hőmérséklet".
  const fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const shown = computed(() => {
    const words = fold(query.value).split(/\s+/).filter(Boolean);
    return props.options.filter((option) => {
      const text = fold(`${option.name} ${option.unit}`);
      return words.every((word) => text.includes(word));
    });
  });
  watch(shown, () => (active.value = Math.min(active.value, Math.max(0, shown.value.length - 1))));

  const optionId = (i) => `${listId.value}-${i}`;
  const reason = (option) =>
    option.refused === 'full'
      ? t('chart.full', { n: option.count })
      : option.refused === 'units'
        ? t('chart.units')
        : '';

  async function show() {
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
    if (focusButton) root.value?.querySelector('[data-add-metric]')?.focus();
  }
  function pick(option) {
    if (!option || option.refused) return;
    close();
    emit('pick', option.key);
  }

  function scrollActive() {
    nextTick(() =>
      document.getElementById(optionId(active.value))?.scrollIntoView({ block: 'nearest' })
    );
  }
  function onKeydown(event) {
    const last = shown.value.length - 1;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (last < 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      active.value = (active.value + step + last + 1) % (last + 1);
      scrollActive();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      pick(shown.value[active.value]);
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
      class="flex items-center justify-center transition-colors"
      :class="[
        plain
          ? 'h-8 gap-1.5 rounded px-2.5 text-[13px] font-medium text-accent hover:bg-accent/10'
          : 'gap-1 rounded-[3px] border border-dashed border-line-strong text-muted hover:border-line-control hover:text-fg',
        plain ? '' : compact ? 'h-[30px] w-[30px]' : 'h-8 px-2 text-[13px]',
      ]"
      :aria-label="buttonLabel || t('chart.addMetricLabel')"
      :title="buttonLabel || t('chart.addMetricLabel')"
      aria-haspopup="dialog"
      :aria-expanded="open"
      data-add-metric
      @click="open ? close() : show()"
    >
      <Plus :class="plain ? 'h-4 w-4' : 'h-3.5 w-3.5'" aria-hidden="true" />
      <template v-if="!compact">{{ text || t('chart.addMetric') }}</template>
    </button>

    <Transition name="gq-menu">
      <div
        v-if="open"
        ref="panel"
        role="dialog"
        :aria-label="t('chart.picker.label')"
        class="absolute top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-line bg-surface shadow-lg"
        :class="side === 'start' ? 'left-0' : 'right-0'"
        data-metric-picker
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
            :aria-activedescendant="shown.length ? optionId(active) : undefined"
            :aria-label="t('chart.picker.search')"
            :placeholder="t('chart.picker.search')"
            autocomplete="off"
            spellcheck="false"
            class="h-9 w-full rounded border border-line-control bg-field pl-8 pr-2 text-sm text-fg placeholder:text-faint focus:border-accent focus:outline-none"
            @keydown="onKeydown"
          />
        </div>
        <ul
          :id="listId"
          role="listbox"
          :aria-label="t('chart.picker.label')"
          class="max-h-72 overflow-y-auto py-1"
        >
          <li
            v-for="(option, i) in shown"
            :id="optionId(i)"
            :key="option.key"
            role="option"
            :aria-selected="i === active"
            :aria-disabled="option.refused ? 'true' : undefined"
            class="flex cursor-pointer items-baseline gap-2 px-3 py-2 text-sm"
            :class="[
              i === active ? 'bg-raised' : '',
              option.refused ? 'cursor-default text-faint' : 'text-fg-secondary hover:text-fg',
            ]"
            :data-option="option.key"
            @pointermove="active = i"
            @click="pick(option)"
          >
            <span class="min-w-0 flex-1">
              {{ option.name }}
              <span v-if="option.refused || option.n" class="block text-xs text-subtle">{{
                option.refused ? reason(option) : t('chart.picker.inChart', { n: option.n })
              }}</span>
            </span>
            <span v-if="option.unit" class="font-mono text-[11px] text-subtle">{{
              option.unit
            }}</span>
          </li>
          <li v-if="!shown.length" class="px-3 py-3 text-sm text-subtle" role="presentation">
            {{
              options.length
                ? t('chart.picker.none', { query: query.trim() })
                : emptyText || t('chart.picker.empty')
            }}
          </li>
        </ul>
      </div>
    </Transition>
  </div>
</template>
