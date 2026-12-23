// The marks of the Events layer (R8) on a MapLibre map: a button for each event, with its
// label beside it where there is room (placeLabels), laid out again as the map moves. In
// time order on the page, so Tab goes along the route; a click (or Enter) hands the event
// to onPick.
import { t } from '@/i18n';
import { maplibre } from './maplibre';
import { eventText, placeLabels } from './routeEvents';

// getMap(): the map; keepOut(): the rectangles over the map that labels keep clear of
// (its buttons, the legend), in the map's pixels.
export function eventMarkers({ getMap, keepOut, onPick }) {
  // In the order given (the most telling first), which is the order labels are placed in.
  let shown = [];
  let frame = 0;

  function show(events) {
    clear();
    const map = getMap();
    if (!map || !events.length) return;
    const byTime = events
      .map((event, rank) => ({ event, rank }))
      .sort((a, b) => a.event.t - b.event.t);
    for (const { event, rank } of byTime) {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = `gq-event gq-event-${event.kind}`;
      element.dataset.event = event.kind;
      element.dataset.eventTime = String(event.t);
      const label = document.createElement('span');
      label.className = 'gq-event-label';
      label.setAttribute('aria-hidden', 'true');
      element.append(label);
      element.addEventListener('click', (e) => {
        e.stopPropagation();
        onPick(event);
      });
      describe(element, label, event);
      // Marks are only made on a map, so MapLibre is in.
      const marker = new (maplibre().Marker)({ element }).setLngLat(event.lngLat).addTo(map);
      shown[rank] = { event, element, label, marker, w: 0, h: 0 };
    }
    shown = shown.filter(Boolean);
    map.on('move', layoutSoon);
    map.on('resize', layoutSoon);
    measure();
    layout();
  }

  function describe(element, label, event) {
    const text = eventText(event);
    label.textContent = text.label;
    element.setAttribute('aria-label', text.name);
    element.setAttribute('aria-description', t('map.event.go'));
    element.title = text.name;
  }

  // The words again (another language or clock), and so the sizes and places.
  function relabel() {
    for (const item of shown) describe(item.element, item.label, item.event);
    measure();
    layout();
  }

  function measure() {
    for (const item of shown) {
      item.element.dataset.label = 'right';
      item.w = item.label.offsetWidth;
      item.h = item.label.offsetHeight;
    }
  }

  function layout() {
    frame = 0;
    const map = getMap();
    if (!map || !shown.length) return;
    const box = map.getContainer();
    const items = shown.map((item) => {
      const point = map.project(item.event.lngLat);
      return { x: point.x, y: point.y, w: item.w, h: item.h };
    });
    const sides = placeLabels(items, {
      keepOut: keepOut(),
      size: { width: box.clientWidth, height: box.clientHeight },
    });
    shown.forEach((item, i) => {
      item.element.dataset.label = sides[i] ?? 'none';
    });
  }
  function layoutSoon() {
    if (!frame) frame = requestAnimationFrame(layout);
  }

  // Outside the stretch picked on a chart, dimmed as the route is ({ from, to } or null).
  function dim(range) {
    for (const item of shown) {
      const out = !!range && (item.event.t < range.from || item.event.t > range.to);
      item.element.classList.toggle('gq-event-out', out);
    }
  }

  function clear() {
    cancelAnimationFrame(frame);
    frame = 0;
    const map = getMap();
    map?.off('move', layoutSoon);
    map?.off('resize', layoutSoon);
    shown.forEach((item) => item.marker.remove());
    shown = [];
  }

  return { show, relabel, layout: layoutSoon, dim, clear };
}
