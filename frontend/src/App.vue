<script setup>
  import { ref, onMounted } from 'vue';
  import { useRouter } from 'vue-router';
  import { setLucideProps, LogOut, Moon, Sun, User } from '@lucide/vue';
  import { api, authToken } from '@/api/client';

  // One icon set for the whole app; thin strokes as in the mockups.
  setLucideProps({ strokeWidth: 1.8 });

  const router = useRouter();
  const token = ref(authToken.get());
  const isDarkMode = ref(localStorage.getItem('darkMode') === 'true');

  function toggleDarkMode() {
    isDarkMode.value = !isDarkMode.value;
    localStorage.setItem('darkMode', isDarkMode.value.toString());
    updateTheme();
  }

  function updateTheme() {
    if (isDarkMode.value) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }

  function handleAuthenticated() {
    token.value = authToken.get();
  }

  function logout() {
    authToken.clear();
    token.value = null;
    router.push('/login');
  }

  onMounted(() => {
    updateTheme();

    if (authToken.get()) {
      api
        .refreshToken()
        .then((data) => {
          authToken.set(data.token);
          token.value = data.token;
        })
        .catch(() => {
          logout();
        });
    }
  });
</script>

<template>
  <div class="min-h-screen flex flex-col bg-canvas text-fg">
    <!-- Navigation bar -->
    <nav class="bg-rail border-b border-line">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="flex justify-between h-16">
          <div class="flex items-center">
            <div class="flex-shrink-0 flex items-center">
              <router-link to="/" class="text-fg text-xl font-bold hover:text-accent"
                >gorque
              </router-link>
            </div>
          </div>
          <div class="flex items-center">
            <!-- Dark Mode switch -->
            <button
              @click="toggleDarkMode"
              :aria-label="isDarkMode ? 'Switch to light theme' : 'Switch to dark theme'"
              :title="isDarkMode ? 'Switch to light theme' : 'Switch to dark theme'"
              class="mr-4 p-2 rounded-full text-fg-secondary hover:bg-raised hover:text-fg"
            >
              <Sun v-if="isDarkMode" class="h-5 w-5 text-warning" aria-hidden="true" />
              <Moon v-else class="h-5 w-5" aria-hidden="true" />
            </button>

            <template v-if="token">
              <div class="hidden md:flex items-center space-x-4">
                <router-link
                  to="/profile"
                  class="text-fg-secondary hover:text-fg hover:bg-raised px-3 py-2 rounded-md text-sm font-medium"
                >
                  <span class="flex items-center">
                    <User class="h-5 w-5 mr-1" aria-hidden="true" />
                    Profile
                  </span>
                </router-link>
                <button
                  @click="logout"
                  class="text-fg-secondary hover:text-danger hover:bg-raised px-3 py-2 rounded-md text-sm font-medium transition duration-150 ease-in-out"
                >
                  <span class="flex items-center">
                    <LogOut class="h-5 w-5 mr-1" aria-hidden="true" />
                    Logout
                  </span>
                </button>
              </div>
            </template>
            <template v-else>
              <div class="hidden md:flex items-center space-x-4">
                <router-link
                  to="/login"
                  class="text-fg-secondary hover:text-fg hover:bg-raised px-3 py-2 rounded-md text-sm font-medium"
                  >Login
                </router-link>
                <router-link
                  to="/register"
                  class="bg-accent text-accent-fg hover:bg-accent-hover px-3 py-2 rounded-md text-sm font-medium transition-colors duration-200"
                >
                  Sign up
                </router-link>
              </div>
            </template>
          </div>
        </div>
      </div>
    </nav>

    <!-- Main content -->
    <router-view
      :token="token"
      @authenticated="handleAuthenticated"
      @logout="logout"
      class="flex-grow"
    />

    <!-- Footer -->
    <footer class="bg-rail border-t border-line text-subtle">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div class="flex flex-col md:flex-row justify-between items-center">
          <div class="mb-2 md:mb-0">
            <p class="text-sm">
              <span>gorque v0.1.0</span>
              <span class="mx-1">|</span>
              <span>&copy; {{ new Date().getFullYear() }} Ákos Fehér</span>
              <span class="mx-1">|</span>
              <a
                href="https://github.com/aafeher/gorque"
                class="text-accent hover:text-accent-hover transition-colors"
                target="_blank"
                rel="noopener noreferrer"
                >GitHub</a
              >
            </p>
          </div>
          <div class="text-sm">
            <span
              >Licensed under
              <a
                href="https://opensource.org/licenses/MIT"
                class="text-accent hover:text-accent-hover transition-colors"
                target="_blank"
                rel="noopener noreferrer"
                >MIT License</a
              ></span
            >
          </div>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped></style>
