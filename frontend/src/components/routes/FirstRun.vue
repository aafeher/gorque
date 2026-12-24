<script setup>
  // The first run (10.3, R13): no routes yet, so the dashboard walks through getting the
  // first one. Three steps: the account (done), connecting Torque Pro (the menu path and
  // the two values to copy; done once a vehicle has turned up), the first drive (waiting:
  // the route list checks for uploads by itself). Under them a few things to try when
  // nothing comes.
  import { computed } from 'vue';
  import { useI18n } from 'vue-i18n';
  import { Check, TriangleAlert } from '@lucide/vue';
  import { isLocalAddress, uploadUrl } from '@/api/client';
  import { useAccountStore } from '@/stores/accountStore';
  import BaseSkeleton from '../ui/BaseSkeleton.vue';
  import CopyField from '../settings/CopyField.vue';

  const props = defineProps({
    // The vehicle uploads came from, once one has.
    vehicle: { type: Object, default: null },
    // The last look for uploads failed (the next one comes anyway).
    failed: { type: Boolean, default: false },
  });
  const { t } = useI18n();
  const account = useAccountStore();
  const url = uploadUrl();
  const local = isLocalAddress(url);

  // done | now | later
  const steps = computed(() => [
    { id: 'account', state: 'done', title: t('firstRun.account') },
    { id: 'connect', state: props.vehicle ? 'done' : 'now', title: t('firstRun.connect') },
    { id: 'drive', state: props.vehicle ? 'now' : 'later', title: t('firstRun.drive') },
  ]);
  const vehicleName = computed(() => props.vehicle?.ProfileName || t('common.unnamedVehicle'));

  const card = {
    done: 'border-line bg-surface',
    now: 'border-line-strong bg-surface shadow-sm',
    later: 'border-line',
  };
  const marker = {
    done: 'bg-accent text-accent-fg',
    now: 'border-2 border-accent font-semibold text-accent',
    later: 'border border-line-strong text-subtle',
  };
</script>

<template>
  <div class="flex flex-col gap-4 text-sm" data-first-run>
    <div>
      <p class="text-xs text-muted">{{ t('firstRun.kicker') }}</p>
      <h1 class="mt-1 text-[22px] font-semibold tracking-tight text-fg">
        {{ t('firstRun.title') }}
      </h1>
    </div>

    <section :aria-label="t('firstRun.steps')" class="flex max-w-[760px] flex-col gap-3.5">
      <p class="text-fg-secondary">{{ t('firstRun.lead') }}</p>
      <ol class="flex flex-col gap-2.5">
        <li
          v-for="(step, n) in steps"
          :key="step.id"
          :data-step="step.id"
          :data-state="step.state"
          :aria-current="step.state === 'now' ? 'step' : undefined"
          class="flex gap-3.5 rounded-lg border p-[18px]"
          :class="card[step.state]"
        >
          <span
            class="flex h-7 w-7 flex-none items-center justify-center rounded-full font-mono text-[13px]"
            :class="marker[step.state]"
            aria-hidden="true"
          >
            <Check v-if="step.state === 'done'" class="h-4 w-4" :stroke-width="2.4" />
            <template v-else>{{ n + 1 }}</template>
          </span>
          <div class="flex min-w-0 flex-1 flex-col gap-2.5">
            <h2
              class="text-[15px] font-semibold"
              :class="step.state === 'done' ? 'text-muted' : 'text-fg'"
            >
              <span class="sr-only">{{ t(`firstRun.${step.state}`) }}</span>
              {{ step.title }}
            </h2>

            <!-- Connect Torque Pro -->
            <template v-if="step.id === 'connect' && step.state === 'now'">
              <i18n-t
                keypath="firstRun.connectText"
                tag="p"
                scope="global"
                class="text-fg-secondary"
              >
                <template #menu>
                  <b class="font-medium text-fg">Settings → Data Logging &amp; Upload</b>
                </template>
                <template #upload>
                  <b class="font-medium text-fg">Upload to webserver</b>
                </template>
              </i18n-t>
              <div class="grid gap-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <CopyField id="first-run-url" :label="t('settings.torque.url')" :value="url" />
                <CopyField
                  v-if="account.user"
                  id="first-run-email"
                  :label="t('settings.torque.email')"
                  :value="account.user.email"
                />
                <BaseSkeleton v-else class="h-[42px] self-end" />
              </div>
              <p v-if="local" data-local-url class="flex gap-2 text-[13px] text-warning">
                <TriangleAlert class="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
                {{ t('settings.torque.localUrl') }}
              </p>
            </template>
            <p
              v-else-if="step.id === 'connect' && step.state === 'done'"
              class="-mt-1 text-[13px] text-muted"
            >
              {{ t('firstRun.connected', { vehicle: vehicleName }) }}
            </p>

            <!-- The first drive: waiting for it -->
            <p
              v-if="step.id === 'drive'"
              role="status"
              data-waiting
              class="flex items-center gap-2.5 text-fg-secondary"
            >
              <span class="relative flex h-2.5 w-2.5 flex-none" aria-hidden="true">
                <span
                  v-if="!failed"
                  class="absolute inset-0 animate-ping rounded-full bg-accent opacity-40 motion-reduce:animate-none"
                />
                <span
                  class="relative h-2.5 w-2.5 rounded-full"
                  :class="failed ? 'bg-line-strong' : 'bg-accent'"
                />
              </span>
              {{ failed ? t('firstRun.checkFailed') : t('firstRun.waiting') }}
            </p>
          </div>
        </li>
      </ol>

      <details data-troubleshoot class="group text-[13px] text-muted">
        <summary
          class="w-fit cursor-pointer list-none rounded-sm [&::-webkit-details-marker]:hidden"
        >
          {{ t('firstRun.stuck') }}
          <span class="text-accent underline-offset-2 hover:text-accent-hover hover:underline">
            {{ t('firstRun.troubleshoot') }}
          </span>
        </summary>
        <ul class="mt-2.5 flex max-w-[640px] list-disc flex-col gap-1.5 pl-5 text-fg-secondary">
          <li>{{ t('firstRun.tips.reach') }}</li>
          <li>{{ t('firstRun.tips.email') }}</li>
          <li>{{ t('firstRun.tips.logging') }}</li>
          <li>
            <i18n-t keypath="firstRun.tips.settings" tag="p" scope="global">
              <template #settings>
                <router-link
                  to="/settings#torque"
                  class="text-accent underline-offset-2 hover:text-accent-hover hover:underline"
                >
                  {{ t('firstRun.tips.settingsLink') }}
                </router-link>
              </template>
            </i18n-t>
          </li>
        </ul>
      </details>
    </section>
  </div>
</template>
