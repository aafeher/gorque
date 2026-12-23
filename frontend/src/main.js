import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import { i18n } from './i18n';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './assets/main.css';
import { primeCssTokens } from './composables/cssTokens';
import { sendDashboardRequests } from './api/early';

// Before anything else: the dashboard's requests are on their way while its page loads.
sendDashboardRequests();

document.title = import.meta.env.VITE_APP_TITLE;
// The theme's colours, read while the page is still empty (the charts and the map use them).
primeCssTokens();
// The typefaces' Latin files, asked for at once: the browser asks for one only once some text
// needs it, and that text then waits for it (the time in the route's title, for one).
for (const family of ['Inter Variable', 'JetBrains Mono Variable']) {
  document.fonts?.load(`1em "${family}"`, '0123456789:').catch(() => {});
}

const pinia = createPinia();

const app = createApp(App);

app.config.devtools = true;

app.use(pinia);
app.use(i18n);
app.use(router);
app.mount('#app');
