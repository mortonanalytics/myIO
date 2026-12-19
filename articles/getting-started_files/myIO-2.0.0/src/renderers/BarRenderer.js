import { easingFor, staggerDelay } from "../transitions/easing.js";
import { resolveColor, tagName } from "../utils/responsive.js";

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
  var barSize = layer.options.barSize == "small" ? 0.5 : 1;
  var bandwidth = chart.options.categoricalScale.xAxis == true ? (chart.width - (m.left + m.right)) / chart.x_banded.length : Math.min(100, (chart.width - (chart.margin.right + chart.margin.left)) / layer.data.length);
  var transitionSpeed = chart.options.transition.speed;

  var bars = chart.chart
    .selectAll("." + tagName("bar", chart.element.id, key))
    .data(data, barKey(layer));

  bars.exit().transition().ease(easingFor(chart, d3.easeQuadIn)).duration(transitionSpeed).attr("y", chart.yScale(0)).attr("height", 0).remove();

  var newBars = bars.enter()
    .append("rect")
    .attr("class", tagName("bar", chart.element.id, key))
    .attr("clip-path", "url(#" + chart.element.id + "clip)")
    .style("fill", function(d) {
      return resolveColor(chart, d[layer.mapping.x_var], layer.color);
    })
    .attr("x", function(d) {
      return defineVerticalScale(chart, d, layer, bandwidth, barSize, chart.options.categoricalScale.xAxis);
    })
    .attr("y", chart.yScale(0))
    .attr("width", barSize * bandwidth - 2)
    .attr("height", 0);

  bars.merge(newBars)
    .transition()
    .ease(easingFor(chart, d3.easeQuadOut))
    .duration(transitionSpeed)
    .delay(staggerDelay(chart, 20))
    .attr("x", function(d) {
      return defineVerticalScale(chart, d, layer, bandwidth, barSize, chart.options.categoricalScale.xAxis);
    })
    .attr("y", function(d) {
      return chart.yScale(Math.max(0, d[layer.mapping.y_var]));
    })
    .attr("width", barSize * bandwidth - 2)
    .attr("height", function(d) {
      return Math.abs(chart.yScale(d[layer.mapping.y_var]) - chart.yScale(0));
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

function defineVerticalScale(chart, d, layer, bandwidth, barSize, scale) {
  switch (scale) {
    case true:
      return barSize == 1 ? chart.xScale(d[layer.mapping.x_var]) : chart.xScale(d[layer.mapping.x_var]) + bandwidth / 4;
    default:
      return barSize == 1 ? chart.xScale(d[layer.mapping.x_var]) - bandwidth / 2 : chart.xScale(d[layer.mapping.x_var]) - bandwidth / 4;
  }
}

function renderHorizontalBars(chart, layer) {
  var m = chart.margin;
  var data = layer.data;
  var key = layer.label;
  var barSize = layer.options.barSize == "small" ? 0.5 : 1;
  var bandwidth = chart.options.categoricalScale.yAxis == true ? (chart.height - (m.top + m.bottom)) / layer.data.length : Math.min(100, (chart.height - (chart.margin.top + chart.margin.bottom)) / layer.data.length);
  var transitionSpeed = chart.options.transition.speed;

  var bars = chart.chart
    .selectAll("." + tagName("bar", chart.element.id, key))
    .data(data, barKey(layer));

  bars.exit().transition().ease(easingFor(chart, d3.easeQuadIn)).duration(transitionSpeed).attr("width", 0).remove();

  var newBars = bars.enter()
    .append("rect")
    .attr("class", tagName("bar", chart.element.id, key))
    .attr("clip-path", "url(#" + chart.element.id + "clip)")
    .style("fill", function(d) {
      return resolveColor(chart, d[layer.mapping.x_var], layer.color);
    })
    .attr("y", function(d) {
      return barSize == 1 ? chart.yScale(d[layer.mapping.x_var]) : chart.yScale(d[layer.mapping.x_var]) + bandwidth / 4;
    })
    .attr("x", function(d) {
      return chart.xScale(Math.min(0, d[layer.mapping.y_var]));
    })
    .attr("height", barSize * bandwidth - 2)
    .attr("width", 0);

  bars.merge(newBars)
    .transition()
    .ease(easingFor(chart, d3.easeQuadOut))
    .duration(transitionSpeed)
    .delay(staggerDelay(chart, 20))
    .attr("y", function(d) {
      return barSize == 1 ? chart.yScale(d[layer.mapping.x_var]) : chart.yScale(d[layer.mapping.x_var]) + bandwidth / 4;
    })
    .attr("x", function(d) {
      return chart.xScale(Math.min(0, d[layer.mapping.y_var]));
    })
    .attr("height", barSize * bandwidth - 2)
    .attr("width", function(d) {
      return Math.abs(chart.xScale(d[layer.mapping.y_var]) - chart.xScale(0));
    });
}
