import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '@/api/client';

// The signed-in account (7.4): its email, name and id, for the account menu and the profile
// page alike, so a new name shows everywhere at once. state: idle, loading, ready or error;
// a failed reload keeps what was there. Loads asked for together share one request.
export const useAccountStore = defineStore('account', () => {
  const user = ref(null);
  const state = ref('idle');
  const error = ref(null);
  let pending = null;
  let generation = 0; // an answer that arrives after sign out is dropped

  function load() {
    if (pending) return pending;
    const mine = generation;
    state.value = 'loading';
    error.value = null;
    pending = api
      .getProfile()
      .then((data) => {
        if (mine !== generation) return;
        user.value = data;
        state.value = 'ready';
      })
      .catch((err) => {
        if (mine !== generation) return;
        error.value = err;
        state.value = 'error';
      })
      .finally(() => {
        if (mine === generation) pending = null;
      });
    return pending;
  }

  // Throws what the request threw; the name changes here only once the server took it.
  async function rename(name) {
    await api.updateProfileName(name);
    if (user.value) user.value = { ...user.value, name };
  }

  function reset() {
    generation++;
    pending = null;
    user.value = null;
    state.value = 'idle';
    error.value = null;
  }

  return { user, state, error, load, rename, reset };
});
