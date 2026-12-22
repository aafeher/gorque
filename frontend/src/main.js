import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import { i18n } from './i18n';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './assets/main.css';

document.title = import.meta.env.VITE_APP_TITLE;

const pinia = createPinia();

const app = createApp(App);

app.config.devtools = true;

app.use(pinia);
app.use(i18n);
app.use(router);
app.mount('#app');
