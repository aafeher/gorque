import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import { readFileSync } from 'fs';
import { resolve } from 'path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const { version } = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8'));

  return {
    plugins: [vue()],
    // vue-i18n's build flags (its esm-bundler build warns without them): Composition API
    // only, messages compiled at run time, no devtools in production.
    define: {
      __VUE_I18N_FULL_INSTALL__: true,
      __VUE_I18N_LEGACY_API__: false,
      __INTLIFY_PROD_DEVTOOLS__: false,
      __INTLIFY_DROP_MESSAGE_COMPILER__: false,
      // The app's version (package.json), shown on the settings page (src/version.js).
      __APP_VERSION__: JSON.stringify(version),
    },
    resolve: {
      alias: {
        '@': resolve(__dirname, 'src'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      hmr: {
        port: 3000,
      },
      proxy: {
        '/api': {
          target: env.VITE_API_URL || 'http://localhost:8080',
          changeOrigin: true,
          secure: false,
        },
      },
    },
    build: {
      outDir: 'dist',
      assetsDir: 'assets',
      sourcemap: mode === 'development',
      // MapLibre (940 kB) and ApexCharts (575 kB) can't be made smaller and come on demand;
      // the app's own chunks stay far below this.
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        output: {
          // Vue and its libraries change seldom: in a chunk of their own, kept by browsers
          // across new versions of the app. MapLibre and ApexCharts get theirs as they are
          // loaded on demand (13.1).
          manualChunks: {
            vendor: ['vue', 'vue-router', 'pinia', 'vue-i18n'],
          },
        },
      },
    },
    css: {
      devSourcemap: true,
    },
  };
});
