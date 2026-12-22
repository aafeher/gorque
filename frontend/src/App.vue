<script setup>
  import { computed, ref, onMounted, onUnmounted, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { setLucideProps } from '@lucide/vue';
  import { ApiError, api, authToken, onSessionExpired } from '@/api/client';
  import { describeError } from '@/api/errors';
  import { sessionTimers, tokenExpiry } from '@/api/session';
  import { useToastStore } from '@/stores/toastStore';
  import AppRail from './components/shell/AppRail.vue';
  import AppTabBar from './components/shell/AppTabBar.vue';
  import AppTopBar from './components/shell/AppTopBar.vue';
  import ToastHost from './components/ui/ToastHost.vue';

  // One icon set for the whole app; thin strokes as in the mockups.
  setLucideProps({ strokeWidth: 1.8 });

  const router = useRouter();
  const route = useRoute();
  const token = ref(authToken.get());
  // Sign in and sign up bring their own full-screen layout. Until the first route is
  // resolved nothing is matched yet; show no bars then either, so none flash.
  const bare = computed(() => route.matched.length === 0 || route.meta.layout === 'auth');
  const user = ref(null);

  async function loadUser() {
    try {
      user.value = await api.getProfile();
    } catch {
      user.value = null;
    }
  }

  function handleAuthenticated() {
    token.value = authToken.get();
    loadUser();
  }

  function signOut() {
    clearTimers();
    toasts.dismiss('session');
    authToken.clear();
    token.value = null;
    user.value = null;
  }

  function logout() {
    signOut();
    router.push('/login');
  }

  // The session ran out (its time is up, or the server said so): to the sign-in page, which
  // says why, and back to this page after signing in.
  function expire() {
    if (!token.value && !authToken.get()) return;
    const here = route.meta.requiresAuth && route.fullPath !== '/' ? route.fullPath : null;
    signOut();
    router.push({ path: '/login', query: { expired: '1', ...(here && { redirect: here }) } });
  }
  onSessionExpired(expire);

  // A few minutes before the token runs out, an offer to stay signed in; at the end, out.
  const toasts = useToastStore();
  const clock = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  let warnTimer = 0;
  let endTimer = 0;
  function clearTimers() {
    clearTimeout(warnTimer);
    clearTimeout(endTimer);
  }
  function scheduleSession() {
    clearTimers();
    toasts.dismiss('session');
    const timers = token.value ? sessionTimers(tokenExpiry(token.value)) : null;
    if (!timers) return;
    if (!timers.endIn) return expire();
    warnTimer = setTimeout(warnSession, timers.warnIn);
    endTimer = setTimeout(expire, timers.endIn);
  }
  function warnSession() {
    const expiry = tokenExpiry(token.value);
    if (!expiry) return;
    toasts.show({
      id: 'session',
      tone: 'warning',
      timeout: 0,
      message: `Your session ends at ${clock.format(expiry)}.`,
      action: { label: 'Stay signed in', run: extendSession },
    });
  }
  async function extendSession() {
    try {
      const data = await api.refreshToken();
      useToken(data.token);
      toasts.show({
        id: 'session-extended',
        tone: 'success',
        timeout: 4000,
        message: `You stay signed in until ${clock.format(tokenExpiry(data.token))}.`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return; // expire() took over
      toasts.show({
        id: 'session',
        tone: 'danger',
        timeout: 0,
        message: describeError(err)?.message || 'Could not extend the session.',
        action: { label: 'Try again', run: extendSession },
      });
    }
  }
  watch(token, scheduleSession);
  // A refreshed token. Within the same second the server can send the very same one back:
  // then `token` doesn't change, so the timers are set here.
  function useToken(next) {
    const same = next === token.value;
    authToken.set(next);
    token.value = next;
    if (same) scheduleSession();
  }
  // Timers can be late after the computer slept: check again when the page is seen.
  function onVisible() {
    if (document.visibilityState === 'visible' && token.value) scheduleSession();
  }

  // Connection lost and back: what is on screen stays usable.
  function onOffline() {
    toasts.show({
      id: 'network',
      tone: 'warning',
      timeout: 0,
      message: "You're offline. What's on screen stays; new data loads once you're back.",
    });
  }
  function onOnline() {
    toasts.show({ id: 'network', tone: 'success', timeout: 4000, message: 'Back online.' });
  }

  onMounted(() => {
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    if (navigator.onLine === false) onOffline();
    if (authToken.get()) {
      api
        .refreshToken()
        .then((data) => {
          useToken(data.token);
          loadUser();
        })
        .catch((err) => {
          // Turned down (401): expire() has taken over. Not reached (offline, server down):
          // keep the session; the pages say what they could not load.
          if (err instanceof ApiError && err.status === 401) return;
          scheduleSession();
          loadUser();
        });
    }
  });
  onUnmounted(() => {
    clearTimers();
    window.removeEventListener('offline', onOffline);
    window.removeEventListener('online', onOnline);
    document.removeEventListener('visibilitychange', onVisible);
  });
</script>

<template>
  <div class="flex min-h-screen bg-canvas text-fg">
    <AppRail v-if="token && !bare" :user="user" class="hidden md:flex" @logout="logout" />
    <div class="flex min-w-0 flex-1 flex-col">
      <AppTopBar
        v-if="!bare"
        :signed-in="!!token"
        :user="user"
        :class="token && 'md:hidden'"
        @logout="logout"
      />
      <router-view
        :token="token"
        class="flex-grow"
        @authenticated="handleAuthenticated"
        @logout="logout"
      />
      <AppTabBar v-if="token && !bare" class="md:hidden" />
    </div>
    <ToastHost :lifted="!!token && !bare" />
  </div>
</template>

<style scoped></style>
