<script setup>
  import { computed, watch, onMounted, ref } from 'vue';
  import VueApexCharts from 'vue3-apexcharts';
  import { ChartLine, CircleAlert, LoaderCircle } from '@lucide/vue';
  import { useChartStore } from '@/stores/chartStore';
  import { useTheme } from '@/composables/useTheme';

  const props = defineProps({
    selectedDeviceId: {
      type: String,
      required: false,
      default: '',
    },
    // Session ids come from the API as strings ("1750502659999").
    selectedSessionId: {
      type: [String, Number],
      required: false,
      default: null,
    },
    chartId: {
      type: Number,
      required: false,
      default: null,
    },
  });

  const chartStore = useChartStore();
  // Reactive, so the charts follow a theme change (also a system one) without a reload.
  const theme = useTheme();
  const isReady = ref(false);

  async function loadData() {
    if (props.selectedDeviceId && props.selectedSessionId) {
      try {
        await chartStore.fetchChartData(props.selectedDeviceId, props.selectedSessionId);
        isReady.value = true;
      } catch (error) {
        console.error('Error loading data:', error);
      }
    }
  }

  // DEBUG: Providing a simple manual configuration example
  function setupDummyCharts() {
    chartStore.chartConfigurations = [
      {
        id: 1,
        title: 'Speeds',
        type: 'line',
        variables: [
          { key: 'kd', name: 'Speed (OBD)', unit: 'km/h' },
          { key: 'kff1001', name: 'Speed (GPS)', unit: 'km/h' },
          { key: 'kff1237', name: 'GPS vs OBD Speed difference', unit: 'km/h' },
        ],
        yAxisTitle: 'Value (km/h)',
      },
    ];
  }

  // ApexCharts writes the font into SVG attributes, so it needs the resolved stacks.
  function chartFonts() {
    const style = getComputedStyle(document.documentElement);
    return {
      sans: style.getPropertyValue('--font-sans').trim(),
      mono: style.getPropertyValue('--font-mono').trim(),
    };
  }

  function getChartOptions(chart) {
    const isDark = theme.isDark.value;
    const fonts = chartFonts();

    return {
      chart: {
        type: chart.type || 'line',
        height: 350,
        toolbar: {
          show: true,
        },
        zoom: {
          enabled: true,
        },
        background: 'transparent',
        fontFamily: fonts.sans,
        foreColor: isDark ? '#d1d5db' : '#374151',
      },
      stroke: {
        curve: 'smooth',
        width: 2,
      },
      title: {
        text: chart.title || 'Chart',
        align: 'center',
        style: {
          color: isDark ? '#f3f4f6' : '#111827',
        },
      },
      xaxis: {
        type: 'datetime',
        title: {
          text: 'Time',
          style: {
            color: isDark ? '#e5e7eb' : '#1f2937',
          },
        },
        labels: {
          datetimeUTC: false,
          format: 'yyyy-MM-dd HH:mm:ss',
          style: {
            colors: isDark ? '#d1d5db' : '#4b5563',
            fontFamily: fonts.mono,
          },
        },
      },
      yaxis: {
        title: {
          text: chart.yAxisTitle || 'Value',
          style: {
            color: isDark ? '#e5e7eb' : '#1f2937',
          },
        },
        labels: {
          style: {
            colors: isDark ? '#d1d5db' : '#4b5563',
            fontFamily: fonts.mono,
          },
        },
      },
      tooltip: {
        x: {
          format: 'yyyy-MM-dd HH:mm:ss',
        },
        theme: isDark ? 'dark' : 'light',
      },
      legend: {
        position: 'top',
        labels: {
          colors: isDark ? '#e5e7eb' : '#1f2937',
        },
      },
      dataLabels: {
        enabled: false,
      },
      grid: {
        borderColor: isDark ? '#374151' : '#e5e7eb',
      },
      theme: {
        mode: isDark ? 'dark' : 'light',
      },
    };
  }

  const chartOptions = computed(() => {
    const isDark = theme.isDark.value;
    const fonts = chartFonts();

    return {
      chart: {
        type: 'line',
        height: 350,
        toolbar: {
          show: true,
        },
        zoom: {
          enabled: true,
        },
        background: 'transparent',
        fontFamily: fonts.sans,
        foreColor: isDark ? '#d1d5db' : '#374151',
      },
      stroke: {
        curve: 'smooth',
        width: 2,
      },
      title: {
        text: 'Speeds',
        align: 'center',
        style: {
          color: isDark ? '#f3f4f6' : '#111827',
        },
      },
      xaxis: {
        type: 'datetime',
        title: {
          text: 'Time',
          style: {
            color: isDark ? '#e5e7eb' : '#1f2937',
          },
        },
        labels: {
          datetimeUTC: false,
          format: 'yyyy-MM-dd HH:mm:ss',
          style: {
            colors: isDark ? '#d1d5db' : '#4b5563',
            fontFamily: fonts.mono,
          },
        },
      },
      yaxis: {
        title: {
          text: 'Value (km/h)',
          style: {
            color: isDark ? '#e5e7eb' : '#1f2937',
          },
        },
        labels: {
          style: {
            colors: isDark ? '#d1d5db' : '#4b5563',
            fontFamily: fonts.mono,
          },
        },
      },
      tooltip: {
        x: {
          format: 'yyyy-MM-dd HH:mm:ss',
        },
        theme: isDark ? 'dark' : 'light',
      },
      legend: {
        position: 'top',
        labels: {
          colors: isDark ? '#e5e7eb' : '#1f2937',
        },
      },
      dataLabels: {
        enabled: false,
      },
      grid: {
        borderColor: isDark ? '#374151' : '#e5e7eb',
      },
      theme: {
        mode: isDark ? 'dark' : 'light',
      },
    };
  });

  watch(
    () => [props.selectedDeviceId, props.selectedSessionId],
    async () => {
      isReady.value = false;
      if (props.selectedDeviceId && props.selectedSessionId) {
        await loadData();
      }
    },
    { immediate: true }
  );

  onMounted(async () => {
    if (props.selectedDeviceId && props.selectedSessionId) {
      await loadData();
    }
  });
</script>

<template>
  <!-- The minimum height gives the loading, error and empty notes room. -->
  <div class="relative min-h-[240px] w-full">
    <div
      v-if="chartStore.loading || chartStore.configLoading"
      class="absolute inset-0 flex items-center justify-center bg-surface/80 z-10"
    >
      <div class="text-center p-4">
        <LoaderCircle class="inline-block animate-spin h-8 w-8 text-accent" aria-hidden="true" />
        <p class="mt-2 text-muted">Loading data...</p>
      </div>
    </div>

    <div
      v-else-if="chartStore.error || chartStore.configError"
      class="absolute inset-0 flex items-center justify-center bg-surface z-10"
    >
      <div class="text-center p-4 text-danger">
        <CircleAlert class="h-10 w-10 mx-auto text-danger" aria-hidden="true" />
        <p class="mt-2">{{ chartStore.error || chartStore.configError }}</p>
      </div>
    </div>

    <div
      v-else-if="!chartStore.initialized || Object.keys(chartStore.chartData).length === 0"
      class="absolute inset-0 flex items-center justify-center bg-surface z-10"
    >
      <div class="text-center p-4 text-subtle">
        <ChartLine class="h-10 w-10 mx-auto text-faint" aria-hidden="true" />
        <p class="mt-2">No data to display</p>
      </div>
    </div>

    <div
      v-if="
        !chartStore.loading &&
        !chartStore.configLoading &&
        !chartStore.error &&
        !chartStore.configError &&
        chartStore.initialized &&
        Object.keys(chartStore.chartData).length > 0
      "
    >
      <div v-if="chartStore.chartConfigurations.length > 0" class="space-y-6">
        <div v-for="chart in chartStore.allChartSeries" :key="chart.id" class="h-[300px]">
          <VueApexCharts
            width="100%"
            height="100%"
            :type="chart.type"
            :options="getChartOptions(chart)"
            :series="chart.series"
          />
        </div>

        <div v-if="chartStore.allChartSeries.length === 0" class="text-center p-4 text-subtle">
          <p>
            No charts to display. (configurations available:
            {{ chartStore.chartConfigurations.length }})
          </p>
        </div>
      </div>

      <div v-else class="h-[400px]">
        <VueApexCharts
          width="100%"
          height="100%"
          type="line"
          :options="chartOptions"
          :series="chartStore.chartSeries"
        />
      </div>
    </div>
  </div>
</template>

<style scoped></style>
