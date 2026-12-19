import { themeStyle } from "../theme/themes.js";
import { measureLabelWidth } from "../utils/text-metrics.js";

// Direct labels at the right-hand end of each line, for themes with endLabels.
// They apply when every visible layer is a line and there are two to four of
// them, and only when the widest label fits in END_LABEL_MAX_SHARE of the chart
// width; otherwise the chart keeps its legend alone. Labels sit at their line's
// last point and are pushed apart vertically so none overlap.
var MAX_SERIES = 4;
var END_LABEL_GAP = 6;
var END_LABEL_PAD = 4;
var END_LABEL_MAX_SHARE = 0.25;
var END_LABEL_FONT = 12;
var END_LABEL_SPACING = 14;

function labelledLayers(chart, state) {
  if (!state || !state.axesChart || chart.config.sparkline || !themeStyle(chart).endLabels) {
    return null;
  }
  var layers = (chart.derived && chart.derived.currentLayers) || [];
  if (layers.length < 2 || layers.length > MAX_SERIES) {
    return null;
  }
  return layers.every(function(layer) { return layer.type === "line"; }) ? layers : null;
}

// Grows the right margin to hold the labels; same rules as the other margin
// fits (never below the configured value, never after setMargin()).
export function fitRightMargin(chart, state) {
  if (!chart.plot || chart.config.layout.marginSet) {
    return false;
  }
  if (chart.runtime.baseMarginRight == null) {
    chart.runtime.baseMarginRight = chart.config.layout.margin.right;
  }
  var target = chart.runtime.baseMarginRight;
  var layers = labelledLayers(chart, state);
  chart.runtime._endLabels = false;
  if (layers) {
    var widest = measureLabelWidth(chart.plot, layers.map(function(layer) { return String(layer.label); }), END_LABEL_FONT + "px", "myIO-end-label");
    var need = Math.ceil(widest + END_LABEL_GAP + END_LABEL_PAD);
    var total = chart.runtime.totalWidth || chart.width;
    if (need <= END_LABEL_MAX_SHARE * total) {
      chart.runtime._endLabels = true;
      target = Math.max(target, need);
    }
  }
  if (target === chart.config.layout.margin.right) {
    return false;
  }
  chart.config.layout.margin.right = target;
  return true;
}

export function syncEndLabels(chart) {
  if (!chart.plot) {
    return;
  }
  var layers = chart.runtime._endLabels ? (chart.derived.currentLayers || []) : [];
  var plotHeight = chart.height - (chart.margin.top + chart.margin.bottom);
  var placed = layers.map(function(layer) {
    var yVar = chart.newY || layer.mapping.y_var;
    var rows = (layer.data || []).filter(function(d) {
      return Number.isFinite(+d[layer.mapping.x_var]) && Number.isFinite(+d[yVar]);
    });
    var last = rows[rows.length - 1];
    return last ? { label: String(layer.label), x: chart.xScale(+last[layer.mapping.x_var]), y: chart.yScale(+last[yVar]) } : null;
  }).filter(Boolean);
  spreadVertically(placed, END_LABEL_SPACING, 0, plotHeight);

  chart.plot.selectAll(".myIO-end-label")
    .data(placed, function(d) { return d.label; })
    .join("text")
    .attr("class", "myIO-end-label")
    .attr("x", function(d) { return d.x + END_LABEL_GAP; })
    .attr("y", function(d) { return d.y; })
    .attr("dy", "0.35em")
    .text(function(d) { return d.label; });
}

// Sorts labels by y, pushes each down until it clears the one above, then pulls
// the stack back up from the bottom edge if it ran past it.
export function spreadVertically(items, spacing, top, bottom) {
  items.sort(function(a, b) { return a.y - b.y; });
  for (var i = 0; i < items.length; i++) {
    items[i].y = Math.max(items[i].y, top, i > 0 ? items[i - 1].y + spacing : top);
  }
  for (var j = items.length - 1; j >= 0; j--) {
    var limit = j === items.length - 1 ? bottom : items[j + 1].y - spacing;
    items[j].y = Math.min(items[j].y, limit);
  }
  return items;
}
