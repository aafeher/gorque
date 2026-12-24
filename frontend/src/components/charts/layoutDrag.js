import { onBeforeUnmount, reactive } from 'vue';

// Dragging in the chart layout (R9b): a metric's chip to another chart or to the zone for a
// chart of its own, a chart by its grip to another place. With a mouse or a pen a drag starts
// once the pointer has moved a few pixels (less is a click); with a finger after a long press,
// so a swipe still scrolls the page. Near the window's top or bottom edge the page scrolls.
// Escape, or letting go away from a target, changes nothing.
//
// item: { kind: 'metric', key, from, label } or { kind: 'panel', id, label }.
// targetAt(state, x, y): where a drop at that point would go, or null.
// onDrop(item, target): the drop.
const MOUSE_SLOP = 4;
const TOUCH_SLOP = 8;
const LONG_PRESS_MS = 450;
const EDGE = 72;
const MAX_SCROLL = 18;

export function useLayoutDrag({ targetAt, onDrop }) {
  const state = reactive({
    active: false,
    kind: null,
    key: null,
    id: null,
    from: null,
    label: '',
    x: 0,
    y: 0,
    target: null,
  });
  let pending = null;
  let swallowClick = false;
  let scrollFrame = 0;

  function listen(on) {
    const method = on ? 'addEventListener' : 'removeEventListener';
    window[method]('pointermove', onMove);
    window[method]('pointerup', onUp);
    window[method]('pointercancel', cancel);
    window[method]('keydown', onKey, true);
  }

  function begin(event, item) {
    if (pending || state.active) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const touch = event.pointerType === 'touch';
    pending = { id: event.pointerId, x: event.clientX, y: event.clientY, touch, item, timer: 0 };
    if (touch) pending.timer = setTimeout(() => activate(pending.x, pending.y), LONG_PRESS_MS);
    listen(true);
  }

  function activate(x, y) {
    if (!pending) return;
    clearTimeout(pending.timer);
    Object.assign(state, { key: null, id: null, from: null }, pending.item, { active: true });
    if (pending.touch) navigator.vibrate?.(10);
    // No text selected on the way.
    window.getSelection?.()?.removeAllRanges();
    point(x, y);
    scrollFrame = requestAnimationFrame(autoScroll);
  }

  function point(x, y) {
    state.x = x;
    state.y = y;
    state.target = targetAt(state, x, y);
  }

  function onMove(event) {
    if (!pending || event.pointerId !== pending.id) return;
    if (!state.active) {
      const moved = Math.hypot(event.clientX - pending.x, event.clientY - pending.y);
      // A finger that moves before the long press is over is scrolling.
      if (pending.touch) {
        if (moved > TOUCH_SLOP) cancel();
        return;
      }
      if (moved <= MOUSE_SLOP) return;
      activate(event.clientX, event.clientY);
    }
    event.preventDefault();
    point(event.clientX, event.clientY);
  }

  function onUp(event) {
    if (!pending || event.pointerId !== pending.id) return;
    const dropped = state.active ? { item: pending.item, target: state.target } : null;
    stop();
    if (!dropped) return;
    // The click that follows letting go is not one on the chip.
    swallowClick = true;
    setTimeout(() => (swallowClick = false), 0);
    if (dropped.target && !dropped.target.refused) onDrop(dropped.item, dropped.target);
  }

  function onKey(event) {
    if (event.key !== 'Escape' || !state.active) return;
    event.preventDefault();
    event.stopPropagation();
    cancel();
  }

  function stop() {
    clearTimeout(pending?.timer);
    cancelAnimationFrame(scrollFrame);
    pending = null;
    listen(false);
    Object.assign(state, { active: false, target: null, kind: null, key: null, id: null });
  }
  const cancel = () => stop();

  // The page scrolls while the pointer is near the window's top or bottom edge, and what is
  // under the pointer then changes.
  function autoScroll() {
    if (!state.active) return;
    const { y } = state;
    const up = EDGE - y;
    const down = y - (window.innerHeight - EDGE);
    const step = up > 0 ? -up : down > 0 ? down : 0;
    if (step) {
      window.scrollBy(
        0,
        Math.sign(step) * Math.ceil((Math.min(Math.abs(step), EDGE) / EDGE) * MAX_SCROLL)
      );
      point(state.x, state.y);
    }
    scrollFrame = requestAnimationFrame(autoScroll);
  }

  // For the chip's click handler: true once, right after a drag.
  const tookClick = () => {
    const took = swallowClick;
    swallowClick = false;
    return took;
  };
  // For the chip's touchmove handler: a finger dragging a chip does not scroll the page.
  const holdScroll = (event) => {
    if (state.active && event.cancelable) event.preventDefault();
  };

  onBeforeUnmount(stop);
  return { state, begin, cancel, tookClick, holdScroll };
}
