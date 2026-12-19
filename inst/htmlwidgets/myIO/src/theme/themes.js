import { OKABE_ITO } from "../themes/palettes.js";

// Named themes. A theme carries everything about the look that is not a CSS
// token: palette, grid, line, marker, bar and label rules. DEFAULTS is the
// classic look; a theme lists only what it changes. Precedence, low to high:
// DEFAULTS -> named theme -> chart overrides -> layer overrides -> interaction
// state; renderers read the resolved values through themeStyle().
export var DEFAULT_THEME_NAME = "classic";

var DEFAULTS = {
  palette: null,
  // behind: draw the axes (and so the grid) under the marks.
  grid: { x: true, y: true, behind: false },
  // [desktop, mobile] px
  lineWidth: [3, 1],
  curve: "monotone",
  // "always" draws a marker on every line vertex; "auto" draws small markers
  // when vertices are at least markers.minSpacing px apart, else only on hover.
  markers: { mode: "always", radius: null, minSpacing: 0 },
  bar: { padding: 0, radius: 0, gap: 2 },
  // Category tick labels: "rotate" keeps a label set level when it fits and
  // otherwise rotates it; "fit" measures, then wraps, then abbreviates, and
  // rotates only as a last resort.
  categoryLabels: "rotate",
  tickFontSize: 13,
  legend: { compact: false },
  endLabels: false
};

// One ordered list serves one, two and many series: a one-series chart uses the
// first slot, a two-series chart the first two, and so on, so a filter that
// drops series never repaints the ones that stay.
var MODERN_MANY = ["#2563A6", "#E8743B", "#14A38B", "#E3A21A", "#D9609A", "#3F8F2E", "#7B5BD6", "#D64545"];

export var THEMES = {
  classic: {},
  modern: {
    palette: MODERN_MANY,
    grid: { x: false, y: true, behind: true },
    lineWidth: [2.25, 1.75],
    curve: "linear",
    markers: { mode: "auto", radius: [3, 2.5], minSpacing: 18 },
    bar: { padding: 0.2, radius: 3, gap: 0 },
    categoryLabels: "fit",
    tickFontSize: 12,
    legend: { compact: true },
    endLabels: true,
    tokens: {
      light: {
        "--chart-primary-color": "#2563A6",
        "--chart-font": "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
        "--chart-grid-color": "#e5e7eb",
        "--chart-grid-opacity": "1",
        "--chart-sheet-accent": "#111827",
        "--chart-slider-thumb": "#2563A6"
      },
      dark: {
        "--chart-primary-color": "#5B9BE0",
        "--chart-font": "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
        "--chart-grid-color": "#374151",
        "--chart-grid-opacity": "1",
        "--chart-slider-thumb": "#5B9BE0"
      }
    }
  }
};

export function themeName(config) {
  var name = config && config.theme && config.theme.name;
  return name && THEMES[name] ? name : DEFAULT_THEME_NAME;
}

export function resolveThemeStyle(name) {
  var theme = THEMES[name] || THEMES[DEFAULT_THEME_NAME];
  var style = {};
  Object.keys(DEFAULTS).forEach(function(key) {
    var base = DEFAULTS[key];
    var over = theme[key];
    style[key] = isPlainObject(base) && isPlainObject(over) ? Object.assign({}, base, over) : (over === undefined ? base : over);
  });
  style.name = THEMES[name] ? name : DEFAULT_THEME_NAME;
  style.tokens = theme.tokens || null;
  return style;
}

// The resolved style for a chart, cached per theme name.
export function themeStyle(chart) {
  var name = themeName(chart && chart.config);
  var runtime = chart && chart.runtime;
  if (runtime && runtime._themeStyle && runtime._themeStyle.name === name) {
    return runtime._themeStyle;
  }
  var style = resolveThemeStyle(name);
  if (runtime) {
    runtime._themeStyle = style;
  }
  return style;
}

// Layers whose colour the wrapper defaulted (colorAuto) take the theme's
// palette: each Okabe-Ito slot maps to the same slot of the theme's ordered
// list, so layer order and grouping are kept. Colours the user passed are never
// touched. Idempotent: mapped colours are no longer Okabe-Ito values.
export function applyThemePalette(config) {
  var style = resolveThemeStyle(themeName(config));
  if (!style.palette || !config || !Array.isArray(config.layers)) {
    return;
  }
  var many = style.palette;
  config.layers.forEach(function(layer) {
    if (!layer || !layer.colorAuto) {
      return;
    }
    layer.color = Array.isArray(layer.color) ? layer.color.map(mapSlot) : mapSlot(layer.color);
  });

  function mapSlot(color) {
    if (typeof color !== "string") {
      return color;
    }
    var slot = OKABE_ITO.map(function(c) { return c.toLowerCase(); }).indexOf(color.toLowerCase());
    return slot === -1 ? color : many[slot % many.length];
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
