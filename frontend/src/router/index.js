import { createRouter, createWebHistory } from 'vue-router';
import Login from '../components/Login.vue';
import Register from '../components/Register.vue';
import Home from '../components/Home.vue';
import Profile from '../components/Profile.vue';
import NotFound from '../components/NotFound.vue';
import { authToken } from '@/api/client';

const routes = [
  // layout 'auth': full-screen pages without the app's bars.
  { path: '/login', component: Login, meta: { requiresGuest: true, layout: 'auth' } },
  { path: '/register', component: Register, meta: { requiresGuest: true, layout: 'auth' } },
  {
    path: '/',
    name: 'home',
    component: Home,
    meta: { requiresAuth: true },
  },
  {
    path: '/profile',
    name: 'profile',
    component: Profile,
    meta: { requiresAuth: true },
  },
];

// Development-only page with all UI building blocks; the block is dropped from production builds.
if (import.meta.env.DEV) {
  routes.push({ path: '/dev/ui', component: () => import('../components/dev/UiGallery.vue') });
}
// Last: any other address.
routes.push({ path: '/:pathMatch(.*)*', name: 'not-found', component: NotFound });

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    // Back and forward: where that page was left (on a phone, the route list too).
    if (savedPosition) return savedPosition;
    // Another page: from the top.
    if (to.path !== from.path) return { top: 0 };
    // Dashboard on a phone: a route opened from the list starts at the top.
    if (!from.query.route && to.query.route && !window.matchMedia('(min-width: 1024px)').matches) {
      return { top: 0 };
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

export default router;
