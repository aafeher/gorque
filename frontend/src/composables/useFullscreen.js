import { onMounted, onUnmounted, ref } from 'vue';

// Full screen for a map: the browser's own where it can do it for an element; otherwise
// (iPhone Safari) the element covers the window, and Escape or the button brings it back.
// changed: called after either, so the map can take its new size.
export function useFullscreen(root, changed = () => {}) {
  const fullscreen = ref(false);
  const coversWindow = ref(false);

  function onFullscreenChange() {
    fullscreen.value = !!root.value && document.fullscreenElement === root.value;
    changed();
  }
  function onKeydown(event) {
    if (event.key === 'Escape' && coversWindow.value) setCoversWindow(false);
  }
  function setCoversWindow(on) {
    coversWindow.value = on;
    fullscreen.value = on;
    document.body.style.overflow = on ? 'hidden' : '';
    if (on) window.addEventListener('keydown', onKeydown);
    else window.removeEventListener('keydown', onKeydown);
    changed();
  }
  async function toggleFullscreen() {
    if (coversWindow.value) return setCoversWindow(false);
    if (document.fullscreenElement) return document.exitFullscreen();
    if (document.fullscreenEnabled && root.value?.requestFullscreen) {
      try {
        await root.value.requestFullscreen();
        return;
      } catch {
        // Refused (no user gesture, iframe policy): cover the window instead.
      }
    }
    setCoversWindow(true);
  }

  onMounted(() => document.addEventListener('fullscreenchange', onFullscreenChange));
  onUnmounted(() => {
    document.removeEventListener('fullscreenchange', onFullscreenChange);
    if (coversWindow.value) setCoversWindow(false);
  });

  return { fullscreen, coversWindow, toggleFullscreen };
}
