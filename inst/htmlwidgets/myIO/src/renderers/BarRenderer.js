import { easingFor, staggerDelay } from "../transitions/easing.js";
import { resolveColor, tagName } from "../utils/responsive.js";
import { themeStyle } from "../theme/themes.js";

export class BarRenderer {
  static type = "bar";
  static traits = { hasAxes: true, referenceLines: true, legendType: "layer", binning: false, rolloverStyle: "element", scaleCapabilities: { invertX: false } };
  static scaleHints = { xScaleType: "band", yScaleType: "linear", yExtentFields: ["y_var"], yZeroBaseline: true, domainMerge: "union" };
  static dataContract = { x_var: { required: true }, y_var: { required: true, numeric: true } };

  render(chart, layer) {
    if (chart.options.flipAxis === true) {
      renderHorizontalBars(chart, layer);
      return;
    }

    renderVerticalBars(chart, layer);
  }

  getHoverSelector(chart, layer) {
    return "." + tagName("bar", chart.dom.element.id, layer.label);
  }

  formatTooltip(chart, d, layer) {
    return { title: layer.mapping.x_var + ": " + d[layer.mapping.x_var], body: layer.mapping.y_var + ": " + d[layer.mapping.y_var], color: layer.color, label: layer.label, value: d[layer.mapping.y_var], raw: d };
  }

  remove(chart, layer) {
    chart.dom.chartArea.selectAll("." + tagName("bar", chart.dom.element.id, layer.label)).transition().ease(easingFor(chart, d3.easeCubic)).duration(500).style("opacity", 0).remove();
  }
}

function renderVerticalBars(chart, layer) {
  var m = chart.margin;
  var data = layer.data;
  var key = layer.label;
  var categorical = chart.options.categoricalScale.xAxis == true;
  var bandwidth = categorical ? (chart.width - (m.left + m.right)) / chart.x_banded.length : Math.min(100, (chart.width - (chart.margin.right + chart.margin.left)) / layer.data.length);
  var geometry = barGeometry(chart, layer, bandwidth);
  var transitionSpeed = chart.options.transition.speed;
  var base = chart.yScale(0);

  function start(d) {
    var x = chart.xScale(d[layer.mapping.x_var]);
    return categorical ? x + geometry.inset : x - geometry.thickness / 2 - geometry.gap / 2;
  }

  var bars = chart.chart
    .selectAll("." + tagName("bar", chart.element.id, key))
    .data(data, barKey(layer));

  bars.exit().transition().ease(easingFor(chart, d3.easeQuadIn)).duration(transitionSpeed)
    .attr("d", function(d) { return barPath(false, start(d), geometry.thickness, base, base, geometry.radius); })
    .remove();

  var newBars = bars.enter()
    .append("path")
    .attr("class", tagName("bar", chart.element.id, key))
    .attr("clip-path", "url(#" + chart.element.id + "clip)")
    .style("fill", function(d) {
      return resolveColor(chart, d[layer.mapping.x_var], layer.color);
    })
    .attr("d", function(d) { return barPath(false, start(d), geometry.thickness, base, base, geometry.radius); });

  bars.merge(newBars)
    .transition()
    .ease(easingFor(chart, d3.easeQuadOut))
    .duration(transitionSpeed)
    .delay(staggerDelay(chart, 20))
    .attr("d", function(d) {
      return barPath(false, start(d), geometry.thickness, base, chart.yScale(d[layer.mapping.y_var]), geometry.radius);
    });
}

// Bars join on their category so a sort or data update moves each bar with its
// category instead of re-labelling bars by position.
function barKey(layer) {
  return function(d, i) {
    var value = d && d[layer.mapping.x_var];
    return value == null ? "__index_" + i : String(value);
  };
}

// Thickness and placement of a bar within its band. The theme's padding is the
// share of the band left empty (split evenly on both sides); `gap` is a fixed px
// trim; barSize "small" halves the bar and keeps it centred.
export function barGeometry(chart, layer, bandwidth) {
  var bar = themeStyle(chart).bar;
  var fraction = (layer.options && layer.options.barSize == "small" ? 0.5 : 1) * (1 - bar.padding);
  return {
    thickness: Math.max(0, fraction * bandwidth - bar.gap),
    inset: bandwidth * (1 - fraction) / 2,
    gap: bar.gap,
    radius: bar.radius
  };
}

// A bar from `base` to `end` along the value axis, `thick` px wide from `pos`
// along the category axis. Only the two corners at the value end are rounded,
// by at most half the thickness or the bar's length. The command sequence is the
// same for every bar so transitions interpolate the numbers.
export function barPath(horizontal, pos, thick, base, end, radius) {
  var length = Math.abs(end - base);
  var r = Math.max(0, Math.min(radius || 0, thick / 2, length));
  var dir = end < base ? -1 : 1;
  var inner = end - dir * r;
  if (horizontal) {
    return "M" + base + "," + pos + "H" + inner + "Q" + end + "," + pos + " " + end + "," + (pos + r) +
      "V" + (pos + thick - r) + "Q" + end + "," + (pos + thick) + " " + inner + "," + (pos + thick) + "H" + base + "Z";
  }
  return "M" + pos + "," + base + "V" + inner + "Q" + pos + "," + end + " " + (pos + r) + "," + end +
    "H" + (pos + thick - r) + "Q" + (pos + thick) + "," + end + " " + (pos + thick) + "," + inner + "V" + base + "Z";
}

function renderHorizontalBars(chart, layer) {
  var m = chart.margin;
  var data = layer.data;
  var key = layer.label;
  var bandwidth = chart.options.categoricalScale.yAxis == true ? (chart.height - (m.top + m.bottom)) / layer.data.length : Math.min(100, (chart.height - (chart.margin.top + chart.margin.bottom)) / layer.data.length);
  var geometry = barGeometry(chart, layer, bandwidth);
  var transitionSpeed = chart.options.transition.speed;
  var base = chart.xScale(0);

  function start(d) {
    return chart.yScale(d[layer.mapping.x_var]) + geometry.inset;
  }

  var bars = chart.chart
    .selectAll("." + tagName("bar", chart.element.id, key))
    .data(data, barKey(layer));

  bars.exit().transition().ease(easingFor(chart, d3.easeQuadIn)).duration(transitionSpeed)
    .attr("d", function(d) { return barPath(true, start(d), geometry.thickness, base, base, geometry.radius); })
    .remove();

  var newBars = bars.enter()
    .append("path")
    .attr("class", tagName("bar", chart.element.id, key))
    .attr("clip-path", "url(#" + chart.element.id + "clip)")
    .style("fill", function(d) {
      return resolveColor(chart, d[layer.mapping.x_var], layer.color);
    })
    .attr("d", function(d) { return barPath(true, start(d), geometry.thickness, base, base, geometry.radius); });

  bars.merge(newBars)
    .transition()
    .ease(easingFor(chart, d3.easeQuadOut))
    .duration(transitionSpeed)
    .delay(staggerDelay(chart, 20))
    .attr("d", function(d) {
      return barPath(true, start(d), geometry.thickness, base, chart.xScale(d[layer.mapping.y_var]), geometry.radius);
    });
}
