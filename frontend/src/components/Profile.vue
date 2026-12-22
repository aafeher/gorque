<script setup>
  import { ref, onMounted, computed } from 'vue';
  import { api } from '@/api/client';

  const profile = ref(null);
  const error = ref(null);
  const loading = ref(true);

  const nameForm = ref({
    name: '',
  });
  const nameLoading = ref(false);
  const nameSuccess = ref(false);

  const passwordForm = ref({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const passwordLoading = ref(false);
  const passwordSuccess = ref(false);
  const passwordsDoNotMatch = computed(() => {
    return (
      passwordForm.value.newPassword !== passwordForm.value.confirmPassword &&
      passwordForm.value.confirmPassword !== ''
    );
  });

  onMounted(async () => {
    try {
      const data = await api.getProfile();
      profile.value = data;
      nameForm.value.name = data.name || '';
    } catch (err) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  });

  const updateName = async () => {
    if (nameLoading.value) return;

    nameLoading.value = true;
    nameSuccess.value = false;
    error.value = null;

    try {
      await api.updateProfileName(nameForm.value.name);
      profile.value.name = nameForm.value.name;
      nameSuccess.value = true;
      setTimeout(() => {
        nameSuccess.value = false;
      }, 3000);
    } catch (err) {
      error.value = err.message;
    } finally {
      nameLoading.value = false;
    }
  };

  const updatePassword = async () => {
    if (passwordLoading.value) return;

    if (passwordForm.value.newPassword !== passwordForm.value.confirmPassword) {
      return;
    }

    passwordLoading.value = true;
    passwordSuccess.value = false;
    error.value = null;

    try {
      await api.updateProfilePassword(
        passwordForm.value.currentPassword,
        passwordForm.value.newPassword
      );
      passwordSuccess.value = true;
      passwordForm.value = {
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      };
      setTimeout(() => {
        passwordSuccess.value = false;
      }, 3000);
    } catch (err) {
      error.value = err.message;
    } finally {
      passwordLoading.value = false;
    }
  };
</script>

<template>
  <main id="main" class="p-4 max-w-5xl mx-auto focus:outline-none">
    <h1 class="text-xl font-bold mb-4 text-fg">Profile</h1>
    <div v-if="loading" class="text-muted">Loading...</div>
    <div v-else-if="error" class="text-danger">{{ error }}</div>
    <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <!-- Left panel: Profile data -->
      <div class="space-y-6">
        <!-- Base information -->
        <div class="bg-surface border border-line shadow-sm rounded-lg p-4">
          <h2 class="text-lg font-semibold mb-3 text-fg">Profile data</h2>
          <p class="mb-2 text-fg-secondary">
            <strong class="text-fg">ID:</strong> <span class="font-mono">{{ profile.id }}</span>
          </p>
          <p class="mb-2 text-fg-secondary">
            <strong class="text-fg">Name:</strong> {{ profile.name }}
          </p>
          <p class="mb-2 text-fg-secondary">
            <strong class="text-fg">Email:</strong> {{ profile.email }}
          </p>
        </div>
      </div>

      <!-- Right content: Forms -->
      <div class="space-y-6">
        <!-- Edit name -->
        <div class="bg-surface border border-line shadow-sm rounded-lg p-4">
          <h2 class="text-lg font-semibold mb-3 text-fg">Update name</h2>
          <form @submit.prevent="updateName" class="space-y-3">
            <div>
              <label for="name" class="block text-sm font-medium text-fg-secondary">Name</label>
              <input
                id="name"
                v-model="nameForm.name"
                type="text"
                class="mt-1 block w-full px-3 py-2 border border-line-control bg-field text-fg rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-accent focus:border-accent"
                required
              />
            </div>
            <div>
              <button
                type="submit"
                class="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-accent-fg bg-accent hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-accent focus:ring-offset-surface"
                :disabled="nameLoading"
              >
                {{ nameLoading ? 'In progress...' : 'Update name' }}
              </button>
            </div>
            <div v-if="nameSuccess" class="text-success text-sm">Name successfully updated</div>
          </form>
        </div>

        <!-- Change password -->
        <div class="bg-surface border border-line shadow-sm rounded-lg p-4">
          <h2 class="text-lg font-semibold mb-3 text-fg">Change password</h2>
          <form @submit.prevent="updatePassword" class="space-y-3">
            <div>
              <label for="current-password" class="block text-sm font-medium text-fg-secondary"
                >Current password</label
              >
              <input
                id="current-password"
                v-model="passwordForm.currentPassword"
                type="password"
                class="mt-1 block w-full px-3 py-2 border border-line-control bg-field text-fg rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-accent focus:border-accent"
                required
              />
            </div>
            <div>
              <label for="new-password" class="block text-sm font-medium text-fg-secondary"
                >New password</label
              >
              <input
                id="new-password"
                v-model="passwordForm.newPassword"
                type="password"
                class="mt-1 block w-full px-3 py-2 border border-line-control bg-field text-fg rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-accent focus:border-accent"
                required
              />
            </div>
            <div>
              <label for="confirm-password" class="block text-sm font-medium text-fg-secondary"
                >Confirm new password</label
              >
              <input
                id="confirm-password"
                v-model="passwordForm.confirmPassword"
                type="password"
                class="mt-1 block w-full px-3 py-2 border border-line-control bg-field text-fg rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-accent focus:border-accent"
                required
              />
            </div>
            <div v-if="passwordsDoNotMatch" class="text-danger text-sm">
              Passwords do not match!
            </div>
            <div>
              <button
                type="submit"
                class="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-accent-fg bg-accent hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-accent focus:ring-offset-surface"
                :disabled="passwordLoading"
              >
                {{ passwordLoading ? 'In progress...' : 'Change password' }}
              </button>
            </div>
            <div v-if="passwordSuccess" class="text-success text-sm">
              Password successfully changed
            </div>
          </form>
        </div>
      </div>
    </div>
  </main>
</template>

<style scoped></style>
