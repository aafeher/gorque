// MapLibre (some 940 kB of the build) and its styles come in a chunk of their own (13.1),
// asked for as soon as a map is on the page: while it loads, the route's records load too,
// and the rest of the page is there without waiting for it. Asked for once; a failed load
// is asked for again next time.
import stylesUrl from 'maplibre-gl/dist/maplibre-gl.css?url';

let lib = null;
let loading = null;

// MapLibre's sheet goes before every other one, as it did when it came with the app: the
// rules of ours that it shares elements with (the map's box, its markers: .gq-event,
// .gq-cursor, .gq-route-end) win where they are as specific. Loaded the usual way, it would
// come last and win.
function loadStyles() {
  const kept = document.head.querySelector('link[data-maplibre-styles]');
  if (kept) kept.remove();
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = stylesUrl;
    link.dataset.maplibreStyles = '';
    link.onload = () => resolve();
    link.onerror = () => {
      link.remove();
      reject(new Error("MapLibre's styles didn't load"));
    };
    document.head.insertBefore(link, document.head.querySelector('link[rel=stylesheet], style'));
  });
}

export function loadMaplibre() {
  if (lib) return Promise.resolve(lib);
  loading ||= Promise.all([import('maplibre-gl'), loadStyles()])
    .then(([module]) => {
      lib = module.default;
      return lib;
    })
    .catch((error) => {
      loading = null;
      throw error;
    });
  return loading;
}

// The same, once the page has painted (13.2b): its words come first, and the library (a
// quarter of a megabyte) doesn't share the connection with what they need. In a tab not on
// show (no frames) a moment later.
export function loadMaplibreAfterPaint() {
  if (lib) return Promise.resolve(lib);
  return new Promise((resolve) => {
    const go = () => {
      clearTimeout(fallback);
      setTimeout(resolve);
    };
    const fallback = setTimeout(go, 500);
    // The frame after next: by then the one with the page in it is on screen.
    requestAnimationFrame(() => requestAnimationFrame(go));
  }).then(loadMaplibre);
}

// MapLibre once it is in (null before): for what is only made once a map exists.
export const maplibre = () => lib;
