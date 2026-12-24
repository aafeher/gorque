// ApexCharts options built from the design tokens (src/assets/tokens.css), so the charts
// share the app's colours and type and follow a theme change, and in the language on show
// (i18n/locale.js), so they follow a language change too.
import { dateFormat, hourClock, locale, numberFormat } from '../../i18n/locale.js';
import { t } from '../../i18n/index.js';
import { cssToken } from '../../composables/cssTokens.js';

// Series colours, in this fixed order: slot n is the chart's nth metric. The order was
// checked for colour-blind separation of neighbours in both themes; a metric past the
// last slot is drawn in the faint text colour rather than in a made-up hue.
export const SERIES_SLOTS = 6;

// The tokens hold RGB channels ("45 212 191"); ApexCharts needs a colour string.
export function channelsToHex(channels) {
  const parts = String(channels).trim().split(/\s+/).map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return '#000000';
  return '#' + parts.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
}

// The current theme's values, from the root element's custom properties (read once a theme).
export function readChartPalette(root = document.documentElement) {
  const token = (name) => cssToken(name, root);
  const color = (name) => channelsToHex(token(`--color-${name}`));
  return {
    fg: color('fg'),
    muted: color('muted'),
    subtle: color('subtle'),
    faint: color('faint'),
    line: color('line'),
    lineStrong: color('line-strong'),
    surface: color('surface'),
    accent: color('accent'),
    series: Array.from({ length: SERIES_SLOTS }, (_, i) => color(`series-${i + 1}`)),
    sans: token('--font-sans'),
    mono: token('--font-mono'),
  };
}

export const seriesColor = (palette, index) => palette.series[index] ?? palette.faint;

const groupedNumber = (fraction) =>
  numberFormat({ maximumFractionDigits: fraction, minimumFractionDigits: 0 });
const tickNumber = groupedNumber(3);
// "12K"; in Hungarian "12 E" (ezer).
const compactNumber = numberFormat({ notation: 'compact', maximumFractionDigits: 1 });
const valueNumbers = [groupedNumber(2), groupedNumber(1), groupedNumber(0)];

// An axis tick: a round number without floating-point noise (0.30000000000000004 → 0.3),
// grouped under 10,000 and compact from there (12K).
export function formatTick(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';
  const clean = Number(value.toPrecision(10));
  if (Math.abs(clean) >= 10000) return compactNumber.format(clean);
  return tickNumber.format(clean === 0 ? 0 : clean);
}

// A reading: two decimals under 10, one under 100, whole numbers from there.
export function formatValue(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '–';
  const size = Math.abs(value);
  return valueNumbers[size < 10 ? 0 : size < 100 ? 1 : 2].format(value);
}

// The unit every metric of a chart shares, or '' when they differ.
export function sharedUnit(series) {
  const units = new Set(series.map((s) => s.unit || ''));
  return units.size === 1 ? [...units][0] : '';
}

// A chart's units in the order its metrics bring them, each with its metrics' indices: one
// axis each, the first on the left, the next on the right (layouts.js keeps it to two).
export function unitGroups(series) {
  const groups = [];
  series.forEach((s, i) => {
    const unit = s.unit || '';
    const group = groups.find((g) => g.unit === unit);
    if (group) group.indices.push(i);
    else groups.push({ unit, indices: [i] });
  });
  return groups;
}

// The names ApexCharts knows the series by (and the CSV export's columns): the metrics'
// names, made unique with the key where two are the same, as the axes find series by name.
export function seriesNames(series) {
  const count = new Map();
  for (const s of series) count.set(s.name, (count.get(s.name) || 0) + 1);
  return series.map((s) => (count.get(s.name) > 1 ? `${s.name} (${s.key})` : s.name));
}

const clock = dateFormat({
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
export const formatClock = (ms) => clock.format(new Date(ms));

// For each metric, its readings by time, to answer "what was every metric at this moment".
// (Not by point index: Torque reads some metrics only now and then.)
export function readingsByTime(series) {
  return series.map((s) => new Map(s.data.filter((p) => p.y !== null).map((p) => [p.x, p.y])));
}

// ApexCharts' own words for dates, made from the browser's Intl: its hu.json starts the week
// on Monday where ApexCharts counts from Sunday, and spells some months its own way. The
// toolbar's titles are ours (chart.toolbar.*).
const TOOLBAR = {
  exportToSVG: 'svg',
  exportToPNG: 'png',
  exportToCSV: 'csv',
  menu: 'menu',
  selection: 'selection',
  selectionZoom: 'selectionZoom',
  zoomIn: 'zoomIn',
  zoomOut: 'zoomOut',
  pan: 'pan',
  reset: 'reset',
};
const monthLong = dateFormat({ month: 'long' });
const monthShort = dateFormat({ month: 'short' });
const dayLong = dateFormat({ weekday: 'long' });
const dayShort = dateFormat({ weekday: 'short' });
const apexLocales = {};
function apexLocale(code) {
  if (apexLocales[code]) return apexLocales[code];
  const months = Array.from({ length: 12 }, (_, m) => new Date(2023, m, 1));
  const days = Array.from({ length: 7 }, (_, d) => new Date(2023, 0, 1 + d)); // Sun 1 Jan 2023
  return (apexLocales[code] = {
    name: code,
    options: {
      months: months.map((d) => monthLong.format(d)),
      shortMonths: months.map((d) => monthShort.format(d)),
      days: days.map((d) => dayLong.format(d)),
      shortDays: days.map((d) => dayShort.format(d)),
      toolbar: Object.fromEntries(
        Object.entries(TOOLBAR).map(([name, key]) => [name, t(`chart.toolbar.${key}`)])
      ),
    },
  });
}
// The axis' day and month labels in each language's order: "22 Jun", "jún. 22.".
const DATE_LABELS = {
  en: { year: 'yyyy', month: 'MMM yyyy', day: 'dd MMM' },
  hu: { year: 'yyyy.', month: 'yyyy. MMM', day: 'MMM dd.' },
};

/**
 * The ApexCharts options for one chart: chart is { series: [{ name, unit, data }] }.
 * The cursor (a line, a dot on each metric and the readings) is not ApexCharts': ChartPanel
 * draws it, so it can show the same moment on every chart and on the map.
 */
export function chartOptions({ chart, palette, isDark }) {
  const groups = unitGroups(chart.series);
  const names = seriesNames(chart.series);
  // Read here, so a computed holding these options makes them again for a new language.
  const code = locale.value;
  const twelve = hourClock.value === '12';
  const axisText = { colors: palette.subtle, fontFamily: palette.mono, fontSize: '11px' };
  const axisTitle = (unit) =>
    unit
      ? {
          text: unit,
          style: {
            color: palette.subtle,
            fontFamily: palette.mono,
            fontSize: '11px',
            fontWeight: 400,
          },
        }
      : { text: undefined };
  const yAxis = (group, i) => ({
    ...(groups.length > 1 && { seriesName: group.indices.map((n) => names[n]), opposite: i > 0 }),
    forceNiceScale: true,
    labels: { formatter: formatTick, style: axisText, minWidth: 32 },
    title: axisTitle(group.unit),
  });

  return {
    chart: {
      type: 'line',
      background: 'transparent',
      fontFamily: palette.sans,
      foreColor: palette.subtle,
      parentHeightOffset: 0,
      locales: [apexLocale(code)],
      defaultLocale: code,
      animations: { enabled: false },
      toolbar: {
        show: true,
        autoSelected: 'zoom',
        tools: {
          download: true,
          selection: false,
          zoom: true,
          zoomin: true,
          zoomout: true,
          pan: true,
          reset: true,
        },
        export: {
          csv: {
            headerCategory: t('chart.csvTime'),
            dateFormatter: (ms) => new Date(ms).toISOString(),
          },
        },
      },
      zoom: {
        enabled: true,
        type: 'x',
        zoomedArea: {
          fill: { color: palette.accent, opacity: 0.12 },
          stroke: { color: palette.accent, opacity: 0.6, width: 1 },
        },
      },
    },
    theme: { mode: isDark ? 'dark' : 'light' },
    colors: chart.series.map((_, i) => seriesColor(palette, i)),
    stroke: { width: 2, curve: 'straight', lineCap: 'round' },
    fill: { type: 'solid', opacity: 1 },
    markers: {
      size: 0,
      strokeColors: palette.surface,
      strokeWidth: 2,
      hover: { size: 0 },
    },
    dataLabels: { enabled: false },
    legend: { show: false },
    grid: {
      borderColor: palette.line,
      strokeDashArray: 0,
      xaxis: { lines: { show: false } },
      yaxis: { lines: { show: true } },
      padding: { top: 0, right: groups.length > 1 ? 4 : 12, bottom: 0, left: 4 },
    },
    xaxis: {
      type: 'datetime',
      // Said outright: new options (a theme change) would otherwise keep a zoom as the
      // chart's starting span, and ApexCharts' reset button would go back to it. The
      // panel puts the picked stretch back after the redraw.
      min: undefined,
      max: undefined,
      labels: {
        datetimeUTC: false,
        datetimeFormatter: {
          ...DATE_LABELS[code],
          // ApexCharts writes AM and PM itself, in English in both languages.
          ...(twelve
            ? { hour: 'h:mm TT', minute: 'h:mm TT', second: 'h:mm:ss TT' }
            : { hour: 'HH:mm', minute: 'HH:mm', second: 'HH:mm:ss' }),
        },
        style: axisText,
      },
      axisBorder: { show: true, color: palette.line },
      axisTicks: { show: true, color: palette.line },
      crosshairs: { show: false },
      tooltip: { enabled: false },
    },
    // One unit: one axis for every metric. Two: an axis each, the metrics found by name.
    yaxis: groups.length > 1 ? groups.map(yAxis) : yAxis(groups[0] || { unit: '' }, 0),
    states: {
      hover: { filter: { type: 'none' } },
      active: { filter: { type: 'none' } },
    },
    tooltip: { enabled: false },
  };
}
