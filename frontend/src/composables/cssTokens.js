// The design tokens in force (src/assets/tokens.css): <html>'s custom properties, read once
// for each theme (13.2b). Reading computed style makes the browser bring the page's style and
// layout up to date first, which is dear while a page is being built; the values only change
// with the theme (the dark class). main.js reads them as the app starts, the page still
// empty; the charts and the map then share that read.
let kept = null; // { root, dark, style, values: Map }

function readAll(root, dark) {
  const style = getComputedStyle(root);
  const values = new Map();
  // Browsers list the custom properties in a computed style; one that doesn't is read by name.
  if (typeof style[Symbol.iterator] === 'function') {
    for (const name of style) {
      if (name.startsWith('--')) values.set(name, style.getPropertyValue(name).trim());
    }
  }
  return { root, dark, style, values };
}

export function cssToken(name, root = document.documentElement) {
  const dark = !!root.classList?.contains('dark');
  if (!kept || kept.root !== root || kept.dark !== dark) kept = readAll(root, dark);
  if (!kept.values.has(name)) kept.values.set(name, kept.style.getPropertyValue(name).trim());
  return kept.values.get(name);
}

export const primeCssTokens = () => cssToken('--color-fg');
