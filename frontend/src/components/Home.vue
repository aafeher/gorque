<script setup>
  import { ref, computed } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { Car, ChartLine, Map as MapIcon } from '@lucide/vue';
  import { formatDate, formatTime } from '@/utils/time-utils';
  import RoutePicker from './routes/RoutePicker.vue';
  import RouteHeader from './routes/RouteHeader.vue';
  import RouteSummary from './routes/RouteSummary.vue';
  import DataMap from './DataMap.vue';
  import DataChart from './DataChart.vue';

  const props = defineProps({
    // null for a moment while signing out, before the sign-in page takes over.
    token: {
      type: String,
      default: null,
    },
  });

  const emit = defineEmits(['authenticated', 'logout']);

  const selectedDeviceId = ref(null);
  const selectedSessionId = ref(null);
  const selectedDevice = ref(null);
  const selectedSession = ref(null);

  // The routes of the vehicle, newest first, for the header's earlier / later buttons.
  const routeItems = ref([]);
  const currentIndex = computed(() =>
    routeItems.value.findIndex((item) => item.id === selectedSessionId.value)
  );
  const currentItem = computed(() => routeItems.value[currentIndex.value] || null);
  const earlierItem = computed(() =>
    currentIndex.value < 0 ? null : routeItems.value[currentIndex.value + 1] || null
  );
  const laterItem = computed(() =>
    currentIndex.value <= 0 ? null : routeItems.value[currentIndex.value - 1] || null
  );

  const route = useRoute();
  const router = useRouter();
  // The route panel follows the URL, so stepping is just a new ?route= (and Back undoes it).
  const goToRoute = (item) => {
    if (item) router.push({ query: { ...route.query, route: item.id } });
  };

  const activeTab = ref('map');
  const tabs = [
    {
      id: 'vehicle',
      icon: Car,
      name: 'Vehicle info',
    },
    {
      id: 'map',
      icon: MapIcon,
      name: 'Route',
    },
    {
      id: 'chart',
      icon: ChartLine,
      name: 'Charts',
    },
  ];

  const filteredDeviceDetails = computed(() => {
    if (!selectedDevice.value) return {};

    const excludedKeys = [
      'DeviceID',
      'ProfileName',
      'ProfileVehicleType',
      'LicensePlate',
      'EngineType',
      'ManufactureYear',
      'RegisterDate',
      'Status',
    ];
    const details = {};

    Object.keys(selectedDevice.value).forEach((key) => {
      if (!excludedKeys.includes(key)) {
        details[key] = selectedDevice.value[key];
      }
    });

    return details;
  });

  const handleDeviceSelected = (device) => {
    if (selectedDeviceId.value !== device.DeviceID) {
      selectedSessionId.value = null;
    }
    selectedDeviceId.value = device.DeviceID;
    selectedDevice.value = device;
  };

  // session is null when the selection is cleared (Back to a URL without a route).
  const handleSessionSelected = (session) => {
    selectedSessionId.value = session ? String(session.SessionID) : null;
    selectedSession.value = session;
  };

  function handleAuthenticated() {
    emit('authenticated');
  }
</script>

<template>
  <div class="flex flex-col">
    <!-- Main content -->
    <main class="flex-grow">
      <div v-if="!token" class="max-w-md mx-auto mt-10 px-4 sm:px-6 lg:px-8">
        <router-view @authenticated="handleAuthenticated" />
      </div>

      <div v-else class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div class="flex flex-col lg:flex-row lg:items-start gap-6">
          <!-- Left side panel: vehicle and routes -->
          <div
            class="flex max-h-[440px] flex-col rounded-lg border border-line bg-surface p-3 shadow-sm lg:sticky lg:top-6 lg:h-[calc(100vh-3rem)] lg:max-h-none lg:w-[300px] lg:flex-none"
          >
            <RoutePicker
              class="min-h-0 flex-1"
              @vehicle-selected="handleDeviceSelected"
              @route-selected="handleSessionSelected"
              @routes-changed="routeItems = $event"
            />
          </div>

          <!-- Right side content -->
          <div class="min-w-0 flex-1 space-y-6">
            <!-- Route header and summary -->
            <div v-if="selectedDeviceId && currentItem" class="space-y-4">
              <RouteHeader
                :vehicle-name="selectedDevice?.ProfileName || ''"
                :item="currentItem"
                :earlier="earlierItem"
                :later="laterItem"
                @go="goToRoute"
              />
              <RouteSummary
                :device-id="selectedDeviceId"
                :session-id="currentItem.id"
                :session="selectedSession"
              />
            </div>

            <!-- Tabs -->
            <div class="bg-surface border border-line overflow-hidden shadow-sm rounded-lg">
              <div class="flex">
                <button
                  v-for="tab in tabs"
                  :key="tab.id"
                  @click="activeTab = tab.id"
                  :class="[
                    'flex-1 py-4 px-4 text-center font-medium transition-all duration-200 text-sm rounded-t-lg border-b-2',
                    activeTab === tab.id
                      ? 'text-fg bg-raised border-accent'
                      : 'text-muted border-transparent hover:bg-raised hover:text-fg',
                  ]"
                >
                  <component
                    :is="tab.icon"
                    class="inline-block h-4 w-4 align-text-bottom"
                    aria-hidden="true"
                  />
                  {{ tab.name }}
                </button>
              </div>

              <!-- Content container -->
              <div class="p-1">
                <!-- Vehicle info content -->
                <div v-if="activeTab === 'vehicle'" class="p-1">
                  <!-- Device data -->
                  <div
                    v-if="selectedDevice"
                    class="bg-surface border border-line overflow-hidden shadow-sm rounded-lg"
                  >
                    <div
                      class="px-4 py-5 sm:px-6 border-b border-line flex justify-between items-center"
                    >
                      <h3 class="text-lg font-medium leading-6 text-fg">
                        {{ selectedDevice.ProfileName || 'N/A' }}
                      </h3>
                      <span
                        class="bg-raised border border-line text-fg-secondary text-xs font-medium font-mono px-2.5 py-1 rounded"
                      >
                        ID: {{ selectedDevice.DeviceID }}
                      </span>
                    </div>
                    <div class="p-6">
                      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div
                          v-for="(value, key) in filteredDeviceDetails"
                          :key="key"
                          class="bg-raised p-3 rounded-lg"
                        >
                          <p class="text-sm text-subtle">{{ key }}</p>
                          <p class="text-md font-medium text-fg font-mono break-words">
                            {{ value || 'N/A' }}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Map content -->
                <div v-if="activeTab === 'map'" class="p-1">
                  <div
                    class="px-4 py-5 sm:px-6 border-b border-line flex justify-between items-center rounded-t-lg"
                  >
                    <h3 class="text-lg font-medium leading-6 text-fg">Map</h3>
                    <span
                      class="bg-raised border border-line text-fg-secondary text-xs font-medium font-mono px-2.5 py-1 rounded"
                      v-if="selectedDeviceId && selectedSessionId"
                    >
                      {{ formatDate(selectedSession.StartTime) }}
                      {{ formatTime(selectedSession.StartTime) }}-{{
                        formatTime(selectedSession.EndTime)
                      }}
                    </span>
                    <span
                      class="bg-raised border border-line text-fg-secondary text-xs font-medium font-mono px-2.5 py-1 rounded"
                      v-if="selectedDeviceId && selectedSessionId"
                    >
                      ID: {{ selectedSessionId }}
                    </span>
                  </div>
                  <DataMap
                    :selectedDeviceId="selectedDeviceId"
                    :selectedSessionId="selectedSessionId"
                    class="rounded-b-lg overflow-hidden"
                  />
                </div>

                <!-- Charts content -->
                <div v-if="activeTab === 'chart'" class="p-1">
                  <div
                    class="px-4 py-5 sm:px-6 border-b border-line flex justify-between items-center rounded-t-lg"
                  >
                    <h3 class="text-lg font-medium leading-6 text-fg">Charts</h3>
                  </div>
                  <div class="p-4 bg-surface rounded-b-lg">
                    <DataChart
                      v-if="selectedDeviceId && selectedSessionId"
                      :selectedDeviceId="selectedDeviceId"
                      :selectedSessionId="selectedSessionId"
                    />
                    <p v-else class="text-subtle p-4 text-center">
                      Select a vehicle and route to view the chart
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped></style>
