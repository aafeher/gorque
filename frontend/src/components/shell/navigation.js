import { LayoutDashboard, UserRound } from '@lucide/vue';

// The main destinations, shared by the desktop rail and the mobile tab bar so both
// always offer the same pages. Vehicles, Compare and Settings join when those pages exist.
export const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/profile', icon: UserRound, label: 'Profile' },
];
