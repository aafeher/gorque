<script setup>
  // Development-only overview of the UI building blocks (route /dev/ui, not in production builds).
  import { ref } from 'vue';
  import { ChevronDown, CircleAlert, Download, Eye, Plus, Route, Trash2 } from '@lucide/vue';
  import BaseBadge from '../ui/BaseBadge.vue';
  import BaseButton from '../ui/BaseButton.vue';
  import BaseCard from '../ui/BaseCard.vue';
  import BaseEmptyState from '../ui/BaseEmptyState.vue';
  import BaseInput from '../ui/BaseInput.vue';
  import BaseMenu from '../ui/BaseMenu.vue';
  import BaseSkeleton from '../ui/BaseSkeleton.vue';

  const variants = ['primary', 'secondary', 'ghost', 'danger'];
  const tones = ['neutral', 'accent', 'success', 'warning', 'danger'];
  const text = ref('');
  const email = ref('not-an-email');
  const sort = ref('Newest first');
  const sorts = ['Newest first', 'Oldest first', 'Longest first'];
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6 px-4 py-8">
    <h1 class="text-xl font-semibold text-fg">UI building blocks</h1>

    <BaseCard title="Button">
      <div class="space-y-4">
        <div v-for="size in ['md', 'sm']" :key="size" class="flex flex-wrap items-center gap-3">
          <BaseButton v-for="v in variants" :key="v" :variant="v" :size="size">{{ v }}</BaseButton>
          <span class="font-mono text-xs text-subtle">size {{ size }}</span>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <BaseButton :icon="Plus">With icon</BaseButton>
          <BaseButton variant="secondary" :icon="Download">Export</BaseButton>
          <BaseButton variant="danger" :icon="Trash2">Delete</BaseButton>
          <BaseButton loading>Loading</BaseButton>
          <BaseButton variant="secondary" disabled>Disabled</BaseButton>
          <BaseButton variant="ghost" to="/">As link</BaseButton>
        </div>
      </div>
    </BaseCard>

    <BaseCard title="Input">
      <div class="grid gap-4 md:grid-cols-2">
        <BaseInput v-model="text" label="Label" placeholder="Placeholder" />
        <BaseInput v-model="text" label="With hint" hint="Shown under the field." />
        <BaseInput v-model="email" label="With error" type="email" error="Enter a valid email." />
        <BaseInput label="Disabled" model-value="Read only value" disabled />
        <BaseInput v-model="text" label="With trailing slot" type="password">
          <template #trailing>
            <BaseButton variant="ghost" size="sm" :icon="Eye" aria-label="Show password" />
          </template>
        </BaseInput>
      </div>
    </BaseCard>

    <div class="grid gap-6 md:grid-cols-2">
      <BaseCard title="Card with actions">
        <template #actions>
          <BaseBadge mono>42 routes</BaseBadge>
          <BaseButton variant="ghost" size="sm" :icon="Plus">Add</BaseButton>
        </template>
        <p class="text-sm text-fg-secondary">Body content. Cards use thin borders, 6 px corners.</p>
        <template #footer>
          <p class="text-xs text-subtle">Footer slot</p>
        </template>
      </BaseCard>

      <BaseCard title="Badge">
        <div class="flex flex-wrap gap-2">
          <BaseBadge v-for="t in tones" :key="t" :tone="t">{{ t }}</BaseBadge>
        </div>
        <div class="mt-3 flex flex-wrap gap-2">
          <BaseBadge mono>ID: 1750502659999</BaseBadge>
          <BaseBadge mono tone="accent">2025-06-21 12:44–13:18</BaseBadge>
        </div>
      </BaseCard>

      <BaseCard title="Skeleton">
        <div class="flex items-center gap-3">
          <BaseSkeleton round class="h-10 w-10" />
          <div class="flex-1 space-y-2">
            <BaseSkeleton class="h-4 w-3/4" />
            <BaseSkeleton class="h-3 w-1/2" />
          </div>
        </div>
        <BaseSkeleton class="mt-4 h-24 w-full" />
      </BaseCard>

      <BaseCard title="Empty state" :padded="false">
        <BaseEmptyState
          :icon="Route"
          title="No routes yet"
          description="Routes appear here after the first upload from Torque."
        >
          <BaseButton variant="secondary" size="sm">Setup guide</BaseButton>
        </BaseEmptyState>
        <div class="border-t border-line">
          <BaseEmptyState
            :icon="CircleAlert"
            tone="danger"
            title="Could not load the map"
            description="HTTP error: 502"
          />
        </div>
      </BaseCard>

      <BaseCard title="Menu">
        <div class="flex flex-wrap items-center gap-3">
          <BaseMenu label="Sort routes" panel-class="w-48 !left-0 !right-auto">
            <template #trigger="{ attrs }">
              <button
                v-bind="attrs"
                type="button"
                class="inline-flex h-8 items-center gap-1.5 rounded border border-line bg-raised px-3 text-sm text-fg hover:bg-raised-hover"
              >
                {{ sort }}
                <ChevronDown class="h-4 w-4" aria-hidden="true" />
              </button>
            </template>
            <template #default="{ close }">
              <button
                v-for="option in sorts"
                :key="option"
                type="button"
                role="menuitemradio"
                :aria-checked="sort === option"
                class="flex w-full px-3 py-2 text-left text-sm text-fg-secondary hover:bg-raised hover:text-fg focus:bg-raised focus:text-fg focus:outline-none aria-checked:text-accent"
                @click="
                  sort = option;
                  close({ focusTrigger: true });
                "
              >
                {{ option }}
              </button>
            </template>
          </BaseMenu>
          <span class="text-sm text-subtle">Arrow keys, Home and End move; Escape closes.</span>
        </div>
      </BaseCard>
    </div>
  </div>
</template>
