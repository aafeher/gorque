<script setup>
  // Split screen for signing in and signing up (R12): what gorque does on the left, the
  // form on the right. On small screens a short intro (logo and headline) stacks above it.
  import { useI18n } from 'vue-i18n';
  import { ArrowUp, ChartLine, Map as MapIcon } from '@lucide/vue';
  import LanguageSwitch from '../shell/LanguageSwitch.vue';
  import ThemeMenu from '../shell/ThemeMenu.vue';
  import RouteArt from './RouteArt.vue';

  const { t } = useI18n();

  const features = [
    { id: 'upload', icon: ArrowUp },
    { id: 'map', icon: MapIcon },
    { id: 'charts', icon: ChartLine },
  ];

  const dotGrid = {
    backgroundImage: 'radial-gradient(rgb(var(--color-line)) 1px, transparent 1px)',
    backgroundSize: '22px 22px',
  };
</script>

<template>
  <div class="relative flex min-h-screen flex-col lg:flex-row">
    <!-- Language and theme for the page (R12): top right of the form side on wide screens,
         of the intro on small ones. -->
    <div class="absolute right-4 top-4 z-10 flex items-center gap-2 lg:right-10 lg:top-8">
      <LanguageSwitch />
      <ThemeMenu placement="down" />
    </div>

    <section
      :aria-label="t('auth.about')"
      class="relative overflow-hidden border-b border-line bg-rail px-6 py-5 lg:flex lg:min-h-screen lg:flex-[1.18_1_0%] lg:flex-col lg:justify-between lg:border-b-0 lg:border-r lg:px-10 lg:py-8"
      :style="dotGrid"
    >
      <!-- The art fills the space between the logo and the text; too cramped on small screens. -->
      <div
        class="pointer-events-none absolute inset-x-0 bottom-[260px] top-[120px] hidden opacity-90 lg:block"
      >
        <RouteArt class="h-full w-full" />
      </div>
      <router-link v-slot="{ href, navigate }" to="/login" custom>
        <a
          :href="href"
          class="relative inline-flex items-center gap-2.5 text-fg"
          aria-label="gorque"
          @click="navigate"
        >
          <!-- The letter comes from CSS, so the link's visible text is its name. -->
          <span
            class="flex h-9 w-9 items-center justify-center rounded bg-accent text-lg font-bold text-accent-fg before:content-['g']"
            aria-hidden="true"
          ></span>
          <span class="text-lg font-semibold tracking-tight">gorque</span>
        </a>
      </router-link>

      <div class="relative mt-8 flex max-w-[520px] flex-col gap-5 lg:mt-0 lg:gap-[22px]">
        <i18n-t
          keypath="auth.headline"
          tag="p"
          scope="global"
          class="text-[26px] font-semibold leading-[1.15] tracking-[-0.02em] text-fg lg:text-[34px]"
        >
          <template #logged>
            <span class="text-accent">{{ t('auth.logged') }}</span>
          </template>
        </i18n-t>
        <ul class="hidden flex-col gap-[22px] sm:flex">
          <li v-for="feature in features" :key="feature.id" class="flex items-start gap-3">
            <span
              class="flex h-9 w-9 flex-none items-center justify-center rounded border border-line-strong bg-surface text-accent"
            >
              <component :is="feature.icon" class="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <div>
              <p class="font-semibold text-fg">{{ t(`auth.features.${feature.id}.title`) }}</p>
              <p class="text-[13px] text-muted">{{ t(`auth.features.${feature.id}.text`) }}</p>
            </div>
          </li>
        </ul>
      </div>
    </section>

    <main id="main" class="flex flex-1 flex-col px-6 py-8 focus:outline-none lg:px-10">
      <div class="flex flex-1 justify-center lg:items-center lg:py-10">
        <div class="w-full max-w-[380px]">
          <slot />
        </div>
      </div>
      <p class="mt-10 text-center font-mono text-xs text-subtle">
        {{ t('auth.footer') }}
      </p>
    </main>
  </div>
</template>
