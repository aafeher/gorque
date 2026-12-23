import { Car, LayoutDashboard, SlidersVertical } from '@lucide/vue';

// The main destinations, shared by the desktop rail and the mobile tab bar so both
// always offer the same pages. Compare joins when that page exists.
// label: a message key; tab: the tab bar's own, shorter one (R11), when it has one.
export const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'nav.dashboard', tab: 'nav.routes' },
  { to: '/vehicles', icon: Car, label: 'nav.vehicles' },
  { to: '/settings', icon: SlidersVertical, label: 'nav.settings' },
];
