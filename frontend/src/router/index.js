import { watch } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import Login from '../components/Login.vue';
import Register from '../components/Register.vue';
import Home from '../components/Home.vue';
import Settings from '../components/Settings.vue';
import Vehicles from '../components/Vehicles.vue';
import NotFound from '../components/NotFound.vue';
import { authToken } from '@/api/client';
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
    // Another page: from the top; to a section of it (/settings#torque), the page goes there
    // itself once that section has its content.
    if (to.path !== from.path) return to.hash ? false : { top: 0 };
    // Dashboard on a phone: a route opened from the list starts at the top.
    if (!from.query.route && to.query.route && !window.matchMedia('(min-width: 1024px)').matches) {
      return { top: 0 };
    }
    // Vehicles on a phone: a vehicle opened from the list starts at the top too.
    if (!from.query.vehicle && to.query.vehicle && to.path === '/vehicles') {
      if (!window.matchMedia('(min-width: 1024px)').matches) return { top: 0 };
    }
    // Another route or vehicle on a wide screen: stay where you are.
    return false;
  },
});

router.beforeEach((to, from, next) => {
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
