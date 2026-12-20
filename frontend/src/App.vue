<script setup>
  import { computed, ref, onMounted } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { setLucideProps } from '@lucide/vue';
  import { api, authToken } from '@/api/client';
  import AppRail from './components/shell/AppRail.vue';
  import AppTabBar from './components/shell/AppTabBar.vue';
  import AppTopBar from './components/shell/AppTopBar.vue';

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

  function logout() {
    authToken.clear();
    token.value = null;
    user.value = null;
    router.push('/login');
  }

  onMounted(() => {
    if (authToken.get()) {
      api
        .refreshToken()
        .then((data) => {
          authToken.set(data.token);
          token.value = data.token;
          loadUser();
        })
        .catch(() => {
          logout();
        });
    }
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
  </div>
</template>

<style scoped></style>
