<script setup>
  import { ref, onMounted } from 'vue';
  import { useRouter } from 'vue-router';
  import { setLucideProps } from '@lucide/vue';
  import { api, authToken } from '@/api/client';
  import AppRail from './components/shell/AppRail.vue';
  import AppTabBar from './components/shell/AppTabBar.vue';
  import AppTopBar from './components/shell/AppTopBar.vue';

  // One icon set for the whole app; thin strokes as in the mockups.
  setLucideProps({ strokeWidth: 1.8 });

  const router = useRouter();
  const token = ref(authToken.get());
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
    <AppRail v-if="token" :user="user" class="hidden md:flex" @logout="logout" />
    <div class="flex min-w-0 flex-1 flex-col">
      <AppTopBar :signed-in="!!token" :user="user" :class="token && 'md:hidden'" @logout="logout" />
      <router-view
        :token="token"
        class="flex-grow"
        @authenticated="handleAuthenticated"
        @logout="logout"
      />
      <AppTabBar v-if="token" class="md:hidden" />
    </div>
  </div>
</template>

<style scoped></style>
