import { createRouter, createWebHistory } from 'vue-router';
import Login from '../components/Login.vue';
import Register from '../components/Register.vue';
import Home from '../components/Home.vue';
import Profile from '../components/Profile.vue';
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

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach((to, from, next) => {
  const isLoggedIn = !!authToken.get();
  if (to.meta.requiresAuth && !isLoggedIn) {
    next('/login');
  } else if (to.meta.requiresGuest && isLoggedIn) {
    // Already signed in: sign in and sign up have nothing to offer.
    next('/');
  } else {
    next();
  }
});

export default router;
