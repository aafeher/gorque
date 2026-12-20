<script setup>
  import { ref, computed } from 'vue';
  import { Car, ChartLine, Map as MapIcon, Route } from '@lucide/vue';
  import { formatDate, formatTime } from '@/utils/time-utils';
  import DeviceList from './DeviceList.vue';
  import SessionList from './SessionList.vue';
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

  const handleSessionSelected = (session) => {
    selectedSessionId.value = session.SessionID;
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
        <div class="flex flex-col lg:flex-row gap-6">
          <!-- Left side panel -->
          <div class="lg:w-1/4 space-y-6">
            <!-- Device list -->
            <div class="bg-surface border border-line overflow-hidden shadow-sm rounded-lg">
              <div class="px-4 py-5 sm:px-6 border-b border-line">
                <h3 class="text-lg font-medium leading-6 text-fg">
                  <Car
                    class="inline-block h-5 w-5 text-subtle align-text-bottom"
                    aria-hidden="true"
                  />
                  Vehicles
                </h3>
              </div>
              <div class="p-4">
                <DeviceList
                  @device-selected="handleDeviceSelected"
                  class="max-h-64 overflow-y-auto"
                />
              </div>
            </div>

            <!-- Session list -->
            <div class="bg-surface border border-line overflow-hidden shadow-sm rounded-lg">
              <div class="px-4 py-5 sm:px-6 border-b border-line">
                <h3 class="text-lg font-medium leading-6 text-fg">
                  <Route
                    class="inline-block h-5 w-5 text-subtle align-text-bottom"
                    aria-hidden="true"
                  />
                  Routes
                </h3>
              </div>
              <div class="p-4">
                <SessionList
                  :selectedDeviceId="selectedDeviceId"
                  @session-selected="handleSessionSelected"
                  class="max-h-64 overflow-y-auto"
                />
              </div>
            </div>
          </div>

          <!-- Right side content -->
          <div class="lg:w-3/4 space-y-6">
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
