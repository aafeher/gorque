import { Car, LayoutDashboard, SlidersVertical } from '@lucide/vue';

// The main destinations, shared by the desktop rail and the mobile tab bar so both
// always offer the same pages. Compare joins when that page exists.
// label: a message key.
export const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'nav.dashboard' },
  { to: '/vehicles', icon: Car, label: 'nav.vehicles' },
  { to: '/settings', icon: SlidersVertical, label: 'nav.settings' },
];
