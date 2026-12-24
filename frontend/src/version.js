// The app's version, from package.json when Vite builds or serves the app (vite.config.js);
// empty where nothing gave it, as in the unit tests.
/* global __APP_VERSION__ */
export const appVersion = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '';
