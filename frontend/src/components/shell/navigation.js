import { Car, LayoutDashboard, UserRound } from '@lucide/vue';

// The main destinations, shared by the desktop rail and the mobile tab bar so both
// always offer the same pages. Compare and Settings join when those pages exist.
// label: a message key.
export const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'nav.dashboard' },
  { to: '/vehicles', icon: Car, label: 'nav.vehicles' },
  { to: '/profile', icon: UserRound, label: 'nav.profile' },
];
