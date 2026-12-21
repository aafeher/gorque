// ApexCharts options built from the design tokens (src/assets/tokens.css), so the charts
// share the app's colours and type and follow a theme change.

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

// The current theme's values, read from the root element's custom properties.
export function readChartPalette(root = document.documentElement) {
  const style = getComputedStyle(root);
  const token = (name) => style.getPropertyValue(name).trim();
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
  new Intl.NumberFormat('en-GB', { maximumFractionDigits: fraction, minimumFractionDigits: 0 });
const tickNumber = groupedNumber(3);
// en-US: "12K" (en-GB writes "12k").
const compactNumber = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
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

const clock = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
export const formatClock = (ms) => clock.format(new Date(ms));

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ESCAPES[c]);

// The tooltip: the time, then each shown metric's reading at that time (value first, then
// the name). Names come from the server, so they are escaped.
export function tooltipHtml(time, rows) {
  const items = rows
    .map(
      (row) =>
        `<div class="gq-tip-row"><span class="gq-tip-key" style="background:${row.color}"></span>` +
        `<span class="gq-tip-value${row.value === null ? ' gq-tip-none' : ''}">${
          row.value === null ? '–' : escapeHtml(formatValue(row.value))
        }${row.unit && row.value !== null ? ` <span class="gq-tip-unit">${escapeHtml(row.unit)}</span>` : ''}</span>` +
        `<span class="gq-tip-name">${escapeHtml(row.name)}</span></div>`
    )
    .join('');
  return `<div class="gq-tip"><div class="gq-tip-time">${formatClock(time)}</div>${items}</div>`;
}

// For each metric, its readings by time, to answer "what was every metric at this moment".
export function readingsByTime(series) {
  return series.map((s) => new Map(s.data.map((p) => [p.x, p.y])));
}

/**
 * The ApexCharts options for one chart.
 * chart: { series: [{ name, unit, data }] }; isShown(index): whether a metric is drawn.
 */
export function chartOptions({ chart, palette, isDark, isShown = () => true }) {
  const unit = sharedUnit(chart.series);
  const readings = readingsByTime(chart.series);
  const axisText = { colors: palette.subtle, fontFamily: palette.mono, fontSize: '11px' };

  return {
    chart: {
      type: 'line',
      background: 'transparent',
      fontFamily: palette.sans,
      foreColor: palette.subtle,
      parentHeightOffset: 0,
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
          csv: { headerCategory: 'Time', dateFormatter: (ms) => new Date(ms).toISOString() },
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
      hover: { size: 5 },
    },
    dataLabels: { enabled: false },
    legend: { show: false },
    grid: {
      borderColor: palette.line,
      strokeDashArray: 0,
      xaxis: { lines: { show: false } },
      yaxis: { lines: { show: true } },
      padding: { top: 0, right: 12, bottom: 0, left: 4 },
    },
    xaxis: {
      type: 'datetime',
      labels: {
        datetimeUTC: false,
        datetimeFormatter: {
          year: 'yyyy',
          month: 'MMM yyyy',
          day: 'dd MMM',
          hour: 'HH:mm',
          minute: 'HH:mm',
          second: 'HH:mm:ss',
        },
        style: axisText,
      },
      axisBorder: { show: true, color: palette.line },
      axisTicks: { show: true, color: palette.line },
      crosshairs: { show: true, stroke: { color: palette.lineStrong, width: 1, dashArray: 0 } },
      tooltip: { enabled: false },
    },
    yaxis: {
      forceNiceScale: true,
      labels: { formatter: formatTick, style: axisText, minWidth: 32 },
      title: unit
        ? {
            text: unit,
            style: {
              color: palette.subtle,
              fontFamily: palette.mono,
              fontSize: '11px',
              fontWeight: 400,
            },
          }
        : { text: undefined },
    },
    states: {
      hover: { filter: { type: 'none' } },
      active: { filter: { type: 'none' } },
    },
    tooltip: {
      // The point nearest the pointer gives the time; the tooltip lists every shown metric
      // at that time (metrics are read at different moments, so not by point index).
      shared: false,
      intersect: false,
      followCursor: false,
      custom: ({ seriesIndex, dataPointIndex, w }) => {
        const time = w.globals.seriesX[seriesIndex]?.[dataPointIndex];
        if (time === undefined) return '';
        const rows = chart.series
          .map((s, i) => ({ i, s }))
          .filter(({ i, s }) => isShown(i) && s.data.length)
          .map(({ i, s }) => ({
            name: s.name,
            unit: s.unit,
            color: seriesColor(palette, i),
            value: readings[i].get(time) ?? null,
          }));
        return tooltipHtml(time, rows);
      },
    },
  };
}
