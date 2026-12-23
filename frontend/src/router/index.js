import { watch } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import Login from '../components/Login.vue';
import Register from '../components/Register.vue';
import Home from '../components/Home.vue';
import Settings from '../components/Settings.vue';
import Vehicles from '../components/Vehicles.vue';
import Compare from '../components/Compare.vue';
import NotFound from '../components/NotFound.vue';
import { authToken } from '@/api/client';
import { rememberPlace, takeScroll } from '@/components/shell/tabMemory';
import { setPageTitle } from '@/composables/usePageTitle';
import { t } from '@/i18n';
import { locale } from '@/i18n/locale';

const routes = [
  // layout 'auth': full-screen pages without the app's bars.
  // title: the key of the tab's title (page.*); the dashboard sets its own (the route on show).
  {
    path: '/login',
    component: Login,
    meta: { requiresGuest: true, layout: 'auth', title: 'page.signIn' },
  },
  {
    path: '/register',
    component: Register,
    meta: { requiresGuest: true, layout: 'auth', title: 'page.register' },
  },
  {
    path: '/',
    name: 'home',
    component: Home,
    meta: { requiresAuth: true },
  },
  // Names its own title too (the vehicle on show).
  {
    path: '/vehicles',
    name: 'vehicles',
    component: Vehicles,
    meta: { requiresAuth: true },
  },
  // Routes side by side (12, R17).
  {
    path: '/compare',
    name: 'compare',
    component: Compare,
    meta: { requiresAuth: true, title: 'page.compare' },
  },
  {
    path: '/settings',
    name: 'settings',
    component: Settings,
    meta: { requiresAuth: true, title: 'page.settings' },
  },
  // The profile was a page of its own until 10.2: old links and bookmarks land there.
  { path: '/profile', redirect: { path: '/settings', hash: '#profile' } },
];

// Development-only page with all UI building blocks; the block is dropped from production builds.
if (import.meta.env.DEV) {
  routes.push({ path: '/dev/ui', component: () => import('../components/dev/UiGallery.vue') });
}
// Last: any other address.
routes.push({
  path: '/:pathMatch(.*)*',
  name: 'not-found',
  component: NotFound,
  meta: { title: 'page.notFound' },
});

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    // Back and forward: where that page was left (on a phone, the route list too).
    if (savedPosition) return savedPosition;
    // A tab's button (10.4): where that tab was left, once the page is long enough again
    // (its lists come from the server).
    const tabTop = takeScroll(to);
    if (tabTop !== null) return reach(tabTop);
    // Another page: from the top; to a section of it (/settings#torque), the page goes there
    // itself once that section has its content.
    if (to.path !== from.path) return to.hash ? false : { top: 0 };
    // On a phone the list and the item are two screens: from one to the other by a link
    // (a route opened, or back to the list from a shared one) starts at the top. Back has
    // its place above.
    if (!window.matchMedia('(min-width: 1024px)').matches) {
      if (!from.query.route !== !to.query.route) return { top: 0 };
      if (to.path === '/vehicles' && !from.query.vehicle !== !to.query.vehicle) return { top: 0 };
    }
    // Another route or vehicle (or on a wide screen): stay where you are.
    return false;
  },
});

// Scrolled down to top, as far as the page allows once it has grown (3 s at most).
function reach(top) {
  return new Promise((resolve) => {
    const start = Date.now();
    const look = () => {
      const room = document.documentElement.scrollHeight - window.innerHeight;
      if (room >= top || Date.now() - start > 3000)
        resolve({ top: Math.min(top, Math.max(room, 0)) });
      else setTimeout(look, 50);
    };
    look();
  });
}

router.beforeEach((to, from, next) => {
  rememberPlace(from);
  const isLoggedIn = !!authToken.get();
  if (to.meta.requiresAuth && !isLoggedIn) {
    // Signing in leads back here (a shared link to a route, say).
    next({ path: '/login', query: to.fullPath === '/' ? {} : { redirect: to.fullPath } });
  } else if (to.meta.requiresGuest && isLoggedIn) {
    // Already signed in: sign in and sign up have nothing to offer.
    next('/');
  } else {
    next();
  }
});

router.afterEach((to) => {
  if (to.meta.title) setPageTitle(t(to.meta.title));
});
// A new language: the title of the page on show too.
watch(locale, () => {
  const { title } = router.currentRoute.value.meta;
  if (title) setPageTitle(t(title));
});

export default router;
