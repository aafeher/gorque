<script setup>
  import { computed, ref, onMounted, onUnmounted, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { storeToRefs } from 'pinia';
  import { useI18n } from 'vue-i18n';
  import { setLucideProps } from '@lucide/vue';
  import { ApiError, api, authToken, onSessionExpired } from '@/api/client';
  import { describeError } from '@/api/errors';
  import { WARN_BEFORE_MS, isActive, sessionTimers, tokenExpiry } from '@/api/session';
  import { useToastStore } from '@/stores/toastStore';
  import { useRouteIndexStore } from '@/stores/routeIndexStore';
  import { useAccountStore } from '@/stores/accountStore';
  import { useCommandPalette } from '@/composables/useCommandPalette';
  import { dateFormat } from '@/i18n/locale';
  import AppRail from './components/shell/AppRail.vue';
  import CommandPalette from './components/shell/CommandPalette.vue';
  import AppTabBar from './components/shell/AppTabBar.vue';
  import { forgetPlaces } from './components/shell/tabMemory';
  import AppTopBar from './components/shell/AppTopBar.vue';
  import ToastHost from './components/ui/ToastHost.vue';

  // "Skip to content" (7.3): past the rail or the top bar to the page itself, the route on a
  // wide screen; on a phone's list screen, the list. Focus only for the jump: a click
  // inside the area afterwards doesn't move it there again.
  function skipToContent() {
    const visible = (el) => el && el.getClientRects().length > 0;
    const target = [
      document.getElementById('main'),
      document.querySelector('[data-skip-target]'),
    ].find(visible);
    if (!target) return;
    target.setAttribute('tabindex', '-1');
    target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
    target.focus();
  }

  // One icon set for the whole app; thin strokes as in the mockups.
  setLucideProps({ strokeWidth: 1.8 });

  const router = useRouter();
  const route = useRoute();
  const { t } = useI18n();
  const token = ref(authToken.get());
  // Sign in and sign up bring their own full-screen layout. Until the first route is
  // resolved (its page may still be loading) nothing is matched yet: go by the address then,
  // so the bars are there from the first paint and the page doesn't move when it comes. A
  // page that needs an account, with none, is about to lead to sign in: no bars either.
  const bare = computed(() => {
    if (route.matched.length) return route.meta.layout === 'auth';
    const { pathname, search, hash } = window.location;
    const next = router.resolve(pathname + search + hash);
    return next.meta.layout === 'auth' || (!!next.meta.requiresAuth && !token.value);
  });
  // The account, shared with the profile page: a new name shows in the menu at once.
  const account = useAccountStore();
  const { user } = storeToRefs(account);
  const loadUser = () => account.load();

  function handleAuthenticated() {
    token.value = authToken.get();
    loadUser();
  }

  // The vehicles and routes of the account (the palette's), not for the next one.
  const routeIndex = useRouteIndexStore();
  const { open: paletteOpen, hide: hidePalette } = useCommandPalette();

  function signOut() {
    clearTimers();
    warned = false;
    toasts.dismiss('session');
    hidePalette();
    authToken.clear();
    token.value = null;
    account.reset();
    routeIndex.reset();
    forgetPlaces();
  }

  function logout() {
    signOut();
    router.push('/login');
  }

  // The session ran out (its time is up, or the server said so): to the sign-in page, which
  // says why, and back to this page after signing in.
  function expire() {
    if (!token.value && !authToken.get()) return;
    // Before the first page is in (its chunk on its way, 13.1) the router is nowhere yet:
    // the page asked for is the one in the address bar.
    const { pathname, search, hash } = window.location;
    const shown = route.matched.length ? route : router.resolve(pathname + search + hash);
    const here = shown.meta.requiresAuth && shown.fullPath !== '/' ? shown.fullPath : null;
    signOut();
    router.push({ path: '/login', query: { expired: '1', ...(here && { redirect: here }) } });
  }
  onSessionExpired(expire);

  // A few minutes before the token runs out: if the app is in use, a new token without a
  // word; if not, an offer to stay signed in, which any input then takes up. At the end, out.
  const toasts = useToastStore();
  const clock = dateFormat({
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  let warnTimer = 0;
  let endTimer = 0;
  // The last input on the page (epoch ms; 0: none since it opened), and whether the
  // warning is out.
  let lastInput = 0;
  let warned = false;
  // When the session was last extended without a word: not again within the warning time,
  // so a server that hands out short tokens can't make it ask over and over.
  let quietAt = 0;
  function clearTimers() {
    clearTimeout(warnTimer);
    clearTimeout(endTimer);
  }
  function scheduleSession() {
    clearTimers();
    warned = false;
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
    if (isActive(lastInput) && Date.now() - quietAt > WARN_BEFORE_MS) {
      quietAt = Date.now();
      return extendSession({ quietly: true });
    }
    warned = true;
    toasts.show({
      id: 'session',
      tone: 'warning',
      timeout: 0,
      message: () => t('session.endsAt', { time: clock.format(expiry) }),
      action: { label: 'session.stay', run: () => extendSession() },
    });
  }
  // One refresh at a time: a click on "Stay signed in" is also input.
  let extending = null;
  function extendSession({ quietly = false } = {}) {
    warned = false;
    extending ||= (async () => {
      try {
        const data = await api.refreshToken();
        useToken(data.token);
        if (quietly) return;
        const until = tokenExpiry(data.token);
        toasts.show({
          id: 'session-extended',
          tone: 'success',
          timeout: 4000,
          message: () => t('session.extended', { time: clock.format(until) }),
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return; // expire() took over
        const expiry = tokenExpiry(token.value);
        toasts.show({
          id: 'session',
          tone: 'danger',
          timeout: 0,
          message: () =>
            [
              describeError(err)?.message || t('session.notExtended'),
              expiry && t('session.stillEndsAt', { time: clock.format(expiry) }),
            ]
              .filter(Boolean)
              .join(' '),
          action: { label: 'common.tryAgain', run: () => extendSession() },
        });
      } finally {
        extending = null;
      }
    })();
    return extending;
  }
  // After the warning, the first input keeps the session. A pointer that moves counts; the
  // browser's own move events for a pointer at rest (as the page changes under it) don't.
  function onInput(event) {
    if (event.type === 'pointermove' && !event.movementX && !event.movementY) return;
    lastInput = Date.now();
    if (warned) extendSession();
  }
  const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];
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
      message: 'network.offline',
    });
  }
  function onOnline() {
    toasts.show({ id: 'network', tone: 'success', timeout: 4000, message: 'network.online' });
  }

  onMounted(() => {
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    for (const type of INPUT_EVENTS) {
      window.addEventListener(type, onInput, { capture: true, passive: true });
    }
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
    for (const type of INPUT_EVENTS) window.removeEventListener(type, onInput, { capture: true });
  });
</script>

<template>
  <!-- inert behind the palette: neither the pointer nor the keyboard nor a screen reader
       reaches the page while it is open -->
  <div class="flex min-h-screen bg-canvas text-fg" :inert="paletteOpen || null">
    <a
      href="#main"
      class="sr-only z-[100] rounded border border-line-strong bg-surface px-3 py-2 text-sm font-medium text-fg shadow-lg focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      @click.prevent="skipToContent"
      >{{ t('shell.skip') }}</a
    >
    <AppRail v-if="token && !bare" :user="user" class="hidden md:flex" @logout="logout" />
    <div class="flex min-w-0 flex-1 flex-col">
      <AppTopBar
        v-if="!bare"
        :signed-in="!!token"
        :user="user"
        :class="token && 'md:hidden'"
        @logout="logout"
      />
      <!-- Each page fades in (7.2); the dashboard stays while only its route changes. -->
      <router-view v-slot="{ Component, route: page }">
        <div :key="page.path" class="gq-enter flex flex-grow flex-col">
          <component
            :is="Component"
            :token="token"
            class="flex-grow"
            @authenticated="handleAuthenticated"
            @logout="logout"
          />
        </div>
      </router-view>
      <AppTabBar v-if="token && !bare" class="md:hidden" />
    </div>
    <ToastHost :lifted="!!token && !bare" />
  </div>
  <CommandPalette v-if="token && !bare" @logout="logout" />
</template>

<style scoped></style>
