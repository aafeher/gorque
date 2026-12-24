import { navItems } from './navigation';

// What each tab of the mobile tab bar keeps (10.4), as a phone's own apps do: the address
// it was left at and how far down the page was. Another tab's button goes back there; for
// this visit only, and forgotten on signing out.
const places = new Map(); // tab (its item's path) → { fullPath, top }
// The scroll a tab's button asked for, for the router's scrollBehavior to take.
let wanted = null;

export function tabOf(path) {
  return navItems.find((item) => item.to === path)?.to ?? null;
}

// Before every navigation: where the page being left was (the last one before another tab
// is where that tab was left).
export function rememberPlace(from) {
  const tab = from.matched.length ? tabOf(from.path) : null;
  if (tab) places.set(tab, { fullPath: from.fullPath, top: Math.round(window.scrollY) });
}

export function placeOf(tab) {
  return places.get(tab) || null;
}

// The scroll for the navigation to fullPath, which a tab's button is about to start.
export function wantScroll(fullPath, top) {
  wanted = { fullPath, top, at: Date.now() };
}
export function takeScroll(to) {
  const asked = wanted;
  if (!asked || asked.fullPath !== to.fullPath || Date.now() - asked.at > 3000) return null;
  wanted = null;
  return asked.top;
}

export function forgetPlaces() {
  places.clear();
  wanted = null;
}
