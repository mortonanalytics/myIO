import { themeStyle } from "../theme/themes.js";

const MOBILE_BREAKPOINT = 600;

export function isMobile(chart) {
  return chart.runtime.totalWidth <= MOBILE_BREAKPOINT;
}

export function responsiveValue(chart, desktop, mobile) {
  return isMobile(chart) ? mobile : desktop;
}

export function pointRadius(chart) {
  return responsiveValue(chart, 5, 3);
}

// Radius of the markers drawn on line vertices: the theme's, else pointRadius.
export function markerRadius(chart) {
  var r = themeStyle(chart).markers.radius;
  return r ? responsiveValue(chart, r[0], r[1]) : pointRadius(chart);
}

// A point layer's radius: options.pointRadius when given, else the chart's.
export function layerPointRadius(chart, layer) {
  var r = layer && layer.options ? +layer.options.pointRadius : NaN;
  return Number.isFinite(r) && r > 0 ? r : pointRadius(chart);
}

export function strokeWidth(chart) {
  var width = themeStyle(chart).lineWidth;
  return responsiveValue(chart, width[0], width[1]);
}

export function tagName(type, elementId, label) {
  return "tag-" + type + "-" + elementId + "-" + String(label).replace(/[^a-zA-Z0-9_-]/g, "");
}

export function isColorSchemeActive(chart) {
  return chart.config.scales.colorScheme.enabled === true;
}

export function resolveColor(chart, colorKeyValue, fallback) {
  return isColorSchemeActive(chart) ? chart.derived.colorDiscrete(colorKeyValue) : fallback;
}

// The curve for a line or area: an explicit curveType wins ("stepAfter",
// "linear", or "monotone" to opt into smoothing), else the theme's default.
// `vertical` areas interpolate along y.
export function curveFor(chart, curveType, vertical) {
  var kind = curveType || themeStyle(chart).curve;
  if (kind === "stepAfter") return d3.curveStepAfter;
  if (kind === "linear") return d3.curveLinear;
  return vertical ? d3.curveMonotoneY : d3.curveMonotoneX;
}
