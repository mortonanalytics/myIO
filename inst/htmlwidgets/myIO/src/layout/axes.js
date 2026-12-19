import { FAB_BAND_BOTTOM, TITLE_TWO_LINE_BOTTOM, getChartHeight } from "./scaffold.js";
import { measureLabelWidth, textWidth } from "../utils/text-metrics.js";
import { themeStyle } from "../theme/themes.js";

// A -90deg rotated <text> grows from its anchor toward SMALLER x by roughly the
// font ascent (~12px at the 13px .myIO-axis-title size), and the SVG root clips
// at x = 0 (overflow: hidden). The anchor must therefore sit at least one ascent
// inside the left edge.
var Y_AXIS_TITLE_INSET = 14;
// d3.axisLeft puts the tick <text> at x = -tickPadding (3) because the tick size
// is negative (grid lines), and updateYAxis nudges it a further .25em (3.25px at
// the 13px .y-label size). The labels' right edge therefore sits
// margin.left - 6.25 from the SVG's left edge.
var Y_TICK_LABEL_GUTTER = 6.25;
// The rotated title's bounding box ends Y_AXIS_TITLE_INSET + the font descent to
// the right of the SVG edge; keep a visible gap between that and the labels.
var Y_TITLE_DESCENT = 3;
var Y_TITLE_CLEARANCE = 4;

// Category tick labels. d3.axisBottom draws them X_TICK_OFFSET below the axis
// line. A label set wider than its band rotates by X_TICK_ANGLE, anchored at its
// end so it runs down and left from its tick. Rotated labels may take at most
// X_TICK_MAX_SHARE of the chart height; longer ones are trimmed with an ellipsis.
var X_TICK_OFFSET = 9;
var X_TICK_ANGLE = 45;
var X_TICK_ROTATED_NUDGE = 4;
var X_TICK_LINE = 16;
var X_TICK_BAND_PAD = 6;
var X_TICK_MAX_SHARE = 0.35;
// A level 13px label occupies 9px offset + one 16px line.
var X_TICK_LEVEL_EXTENT = X_TICK_OFFSET + X_TICK_LINE;
// What sits under the tick labels in the bottom margin: the x-axis title's band
// (baseline margin.bottom - 16, ~13px tall) or, without a title, the inline
// legend's first row (baseline 8px above the SVG bottom); a second legend row
// adds X_LEGEND_ROW.
var X_TITLE_BAND = 33;
var X_LEGEND_BAND = 25;
var X_BARE_BAND = 4;
var X_LEGEND_ROW = 16;

export function syncAxes(chart, state, options) {
  if (!state.axesChart) {
    return;
  }

  renderAxes(chart, { isInitialRender: options && options.isInitialRender });
}

export function addAxes(chart) {
  renderAxes(chart, { isInitialRender: true });
}

export function updateAxes(chart) {
  renderAxes(chart);
}

export function renderAxes(chart, options) {
  var m = chart.margin;
  var chartHeight = getChartHeight(chart);
  var transitionSpeed = chart.options.transition.speed;
  // "yearMon" expects x as R numeric dates (days since 1970-01-01), e.g.
  // as.numeric(as.Date("2024-01-01")). Values outside (-1e6, 1e6) are treated as
  // already-converted milliseconds-since-epoch (JS convention) so callers passing
  // raw POSIX millis don't get a date 86,400x in the future.
  var xFormat = chart.options.xAxisFormat === "yearMon" ? function(x) {
    var n = +x;
    var ms = Number.isFinite(n) && Math.abs(n) < 1e6 ? n * 86400000 : n;
    var date = new Date(ms);
    return Number.isFinite(date.getTime()) ? d3.utcFormat("%b %d")(date) : x;
  } : chart.options.xAxisFormat ? d3.format(chart.options.xAxisFormat) : null;
  var yFormat = chart.options.yAxisFormat ? d3.format(chart.options.yAxisFormat) : null;
  var xAxis = chart.plot.selectAll(".x-axis")
    .data([null])
    .join("g")
    .attr("class", "x-axis");
  var yAxis = chart.plot.selectAll(".y-axis")
    .data([null])
    .join("g")
    .attr("class", "y-axis");
  if (themeStyle(chart).grid.behind) {
    yAxis.lower();
    xAxis.lower();
  }
  var xAxisSelection = options && options.isInitialRender ? xAxis : xAxis.transition().ease(d3.easeQuad).duration(transitionSpeed);

  if (chart.options.suppressAxis && chart.options.suppressAxis.xAxis === true) {
    xAxis.selectAll("*").remove();
    chart.runtime = chart.runtime || {};
    chart.runtime.xTickLayout = { extent: 0, overhang: 0 };
  } else {
    switch (chart.options.categoricalScale.xAxis) {
    case true:
      var tickLayout = categoricalTickLayout(chart);
      // Wrapped labels are rebuilt as <tspan>s, which a transition's text()
      // would wipe on its first frame, so that layout draws without one.
      var categoricalAxis = tickLayout.wrap ? xAxis : xAxisSelection;
      var categoricalLabels = categoricalAxis
        .attr("transform", "translate(0," + (chartHeight - (m.top + m.bottom)) + ")")
        .call(d3.axisBottom(chart.xScale).tickFormat(tickLayout.format))
        .selectAll("text");
      if (tickLayout.rotate) {
        categoricalLabels
          .attr("x", -X_TICK_ROTATED_NUDGE)
          .attr("y", 0)
          .attr("dx", null)
          .attr("dy", ".35em")
          .attr("text-anchor", "end")
          .attr("transform", "translate(0," + X_TICK_OFFSET + ") rotate(-" + X_TICK_ANGLE + ")");
      } else {
        categoricalLabels
          .attr("x", 0)
          .attr("dx", null)
          .attr("text-anchor", "middle")
          .attr("transform", null);
      }
      if (tickLayout.wrap) {
        xAxis.selectAll(".tick text").each(function(value) {
          var lines = tickLayout.wrap[String(value)];
          if (!lines || lines.length < 2) {
            return;
          }
          var node = d3.select(this);
          node.text(null);
          lines.forEach(function(line, i) {
            node.append("tspan").attr("x", 0).attr("dy", i === 0 ? "0.71em" : "1.2em").text(line);
          });
          node.attr("dy", null);
        });
      }
      break;
    case false:
      chart.runtime = chart.runtime || {};
      chart.runtime.xTickLayout = { extent: X_TICK_LEVEL_EXTENT, overhang: 0 };
      var xAxisGenerator = d3.axisBottom(chart.xScale)
        .tickSize(themeStyle(chart).grid.x ? -(chartHeight - (m.top + m.bottom)) : 0);
      var xTickLabels = normalizeTickLabels(chart.options.xTickLabels);
      if (xTickLabels) {
        xAxisGenerator
          .tickValues(Object.keys(xTickLabels).map(function(value) { return +value; }))
          .tickFormat(function(value) {
            var label = xTickLabels[String(value)];
            return label == null ? value : label;
          });
      } else {
        xAxisGenerator.ticks(continuousXTickCount(chart.width - (m.left + m.right)));
        if (xFormat) {
          xAxisGenerator.tickFormat(xFormat);
        }
      }
      // Numeric ticks stay level; narrow plots get fewer of them instead of
      // rotated labels. Named tick labels can be long, so they still rotate.
      var rotateX = !!xTickLabels && chart.width < 550;
      xAxisSelection
        .attr("transform", "translate(0," + (chartHeight - (m.top + m.bottom)) + ")")
        .call(xAxisGenerator)
        .selectAll("text")
        .attr("dy", "1.25em")
        .attr("text-anchor", rotateX ? "end" : "middle")
        .attr("transform", rotateX ? "rotate(-65)" : "rotate(-0)");
    }
  }

  applyAxisStyles(xAxis, "x");
  updateYAxis(chart, chart.yScale, yAxis, options);
  renderAxisTitles(chart);
}

export function updateYAxis(chart, yScale, yAxisSelection, options) {
  var yFormat = chart.options.yAxisFormat ? d3.format(chart.options.yAxisFormat) : null;
  var chartHeight = getChartHeight(chart);
  var transitionSpeed = chart.options.transition.speed;
  var currentFormatY = chart.newScaleY ? d3.format(chart.newScaleY) : yFormat;
  var yAxis = yAxisSelection || chart.plot.selectAll(".y-axis");
  var axisCall = options && options.isInitialRender ? yAxis : yAxis.transition().ease(d3.easeQuad).duration(transitionSpeed);

  if (chart.options.suppressAxis && chart.options.suppressAxis.yAxis === true) {
    yAxis.selectAll("*").remove();
    chart.runtime = chart.runtime || {};
    chart.runtime.yTickText = null;
    return;
  }

  var yAxisGenerator = d3.axisLeft(yScale).tickSize(themeStyle(chart).grid.y ? -(chart.width - (chart.margin.right + chart.margin.left)) : 0);
  var yTickLabels = normalizeTickLabels(chart.options.yTickLabels);
  if (yTickLabels && typeof yScale.invert === "function") {
    var yDomain = yScale.domain();
    var yLow = Math.min(yDomain[0], yDomain[yDomain.length - 1]);
    var yHigh = Math.max(yDomain[0], yDomain[yDomain.length - 1]);
    yAxisGenerator
      .tickValues(Object.keys(yTickLabels)
        .map(function(value) { return +value; })
        .filter(function(value) { return value >= yLow && value <= yHigh; }))
      .tickFormat(function(value) {
        var label = yTickLabels[String(value)];
        return label == null ? value : label;
      });
  } else if (typeof yScale.ticks === "function") {
    yAxisGenerator.ticks(chartHeight < 450 ? 5 : 10);
    var semantics = chart.derived && chart.derived.scaleSemantics;
    if (semantics && semantics.yIntegerTicks === true) {
      // Ranks and counts have no half-steps; drop any d3 picked and keep at
      // least the domain endpoints so a short axis is not left blank.
      var wholeTicks = yAxisGenerator.scale().ticks(chartHeight < 450 ? 5 : 10)
        .filter(Number.isInteger);
      if (wholeTicks.length === 0) {
        var bounds = yScale.domain();
        wholeTicks = [Math.ceil(Math.min.apply(null, bounds)), Math.floor(Math.max.apply(null, bounds))]
          .filter(Number.isInteger)
          .filter(function(value, index, self) { return self.indexOf(value) === index; });
      }
      yAxisGenerator.tickValues(wholeTicks);
    }
    if (currentFormatY) {
      yAxisGenerator.tickFormat(currentFormatY);
    }
  }

  // Stash the strings this generator is about to render. When the axis is drawn
  // through a transition the text lands on the first animation frame, so the DOM
  // still holds the previous labels; fitLeftMargin has to measure these instead.
  chart.runtime = chart.runtime || {};
  chart.runtime.yTickText = axisTickText(yScale, yAxisGenerator);

  axisCall
    .call(yAxisGenerator)
    .selectAll("text")
    .attr("dx", "-.25em");

  applyAxisStyles(chart.plot.selectAll(".y-axis"), "y");
}

// The tick strings d3-axis would render, resolved the same way d3-axis resolves
// them: explicit tickValues/tickFormat when configured, otherwise the scale's
// own ticks()/tickFormat() driven by the generator's tickArguments.
function axisTickText(scale, axis) {
  var values = axis.tickValues();
  if (values == null) {
    values = typeof scale.ticks === "function"
      ? scale.ticks.apply(scale, axis.tickArguments())
      : scale.domain();
  }
  var format = axis.tickFormat();
  if (format == null) {
    format = typeof scale.tickFormat === "function"
      ? scale.tickFormat.apply(scale, axis.tickArguments())
      : function(value) { return String(value); };
  }
  return values.map(function(value, i) { return String(format(value, i)); });
}

// The rotated y-axis title owns a fixed band at the SVG's left edge. When the
// widest y tick label is wider than what is left of margin.left after that band,
// the two collide (a "$,.0f" format on 3-digit data does it at the 50px default).
// Grow the left margin to fit. Never below the configured value, never at all
// once the user has called setMargin(), and grow-only relative to a stashed
// baseline so repeated renders converge instead of ratcheting.
export function fitLeftMargin(chart, state) {
  if (!state || !state.axesChart || !chart.plot || chart.config.sparkline) {
    return false;
  }
  if (chart.config.layout.marginSet) {
    return false;
  }
  if (chart.runtime.baseMarginLeft == null) {
    chart.runtime.baseMarginLeft = chart.config.layout.margin.left;
  }
  var widest = 0;
  var stashed = chart.runtime && chart.runtime.yTickText;
  if (stashed && stashed.length > 0) {
    widest = measureLabelWidth(chart.plot, stashed, themeStyle(chart).tickFontSize + "px", "y-label");
  } else {
    chart.plot.selectAll(".y-axis .tick text").each(function() {
      var w = textWidth(this, this.textContent);
      if (w > widest) {
        widest = w;
      }
    });
  }
  if (widest <= 0) {
    return false;
  }
  var titleBand = chart.options.yAxisLabel
    ? Y_AXIS_TITLE_INSET + Y_TITLE_DESCENT + Y_TITLE_CLEARANCE
    : Y_TITLE_CLEARANCE;
  // Rotated category labels run left from their tick; the first must not run
  // past the SVG's left edge.
  var overhang = chart.runtime.xTickLayout ? chart.runtime.xTickLayout.overhang : 0;
  var target = Math.max(
    chart.runtime.baseMarginLeft,
    Math.ceil(widest + Y_TICK_LABEL_GUTTER + titleBand),
    Math.ceil(overhang)
  );
  if (target === chart.config.layout.margin.left) {
    return false;
  }
  chart.config.layout.margin.left = target;
  return true;
}

// The floating action button is an overlay pinned to the container's top-right
// corner and is the only route to the legend on panel-legend charts, so it
// cannot be moved out of the plot's way -- a narrow plot gives up the band
// instead. Wide containers keep their configured top margin. Never applies once
// the user has called setMargin(), and the target is absolute rather than
// grow-only so widening the container puts the margin back.
export function fitTopMargin(chart, state) {
  if (!state || !chart.plot || chart.config.sparkline) {
    return false;
  }
  if (chart.config.layout.marginSet) {
    return false;
  }
  if (chart.runtime.baseMarginTop == null) {
    chart.runtime.baseMarginTop = chart.config.layout.margin.top;
  }
  // The button is permanent chrome pinned to the same top-right band on both
  // tiers, so the band is reserved on both. Leaving the wide tier unreserved
  // left whichever mark happened to land in the corner sitting under the
  // button, which is a data-dependent defect rather than a layout choice.
  var target = state.axesChart
    ? Math.max(chart.runtime.baseMarginTop, FAB_BAND_BOTTOM)
    : chart.runtime.baseMarginTop;
  // A title wrapped onto a second line (scaffold.js fitTitleText) needs room
  // above the plot on every chart type that is laid out from margin.top.
  if (chart.runtime.titleLines > 1) {
    target = Math.max(target, TITLE_TWO_LINE_BOTTOM);
  }
  if (target === chart.config.layout.margin.top) {
    return false;
  }
  chart.config.layout.margin.top = target;
  return true;
}

// Lays out the category labels against their band. The "rotate" strategy keeps
// a label set level when the widest fits and otherwise rotates it. The "fit"
// strategy measures, then wraps onto two lines, then abbreviates the second
// line, and rotates only when a label would keep fewer than FIT_MIN_CHARS. A
// rotated set is trimmed when it would take more than X_TICK_MAX_SHARE of the
// chart height. Stashes the vertical extent and the first label's overhang past
// the plot's left edge for the margin fits.
var FIT_MIN_CHARS = 4;

function categoricalTickLayout(chart) {
  var style = themeStyle(chart);
  var font = style.tickFontSize + "px";
  var line = Math.round(style.tickFontSize * 1.23);
  var domain = typeof chart.xScale.domain === "function" ? chart.xScale.domain() : [];
  var labels = domain.map(function(value) { return String(value); });
  var plotWidth = chart.width - (chart.margin.left + chart.margin.right);
  var band = labels.length > 0 ? plotWidth / labels.length : plotWidth;
  var room = band - X_TICK_BAND_PAD;
  var width = function(text) { return measureLabelWidth(chart.plot, [text], font, "x-label"); };
  var widest = labels.length > 0 ? measureLabelWidth(chart.plot, labels, font, "x-label") : 0;
  var layout = { rotate: false, wrap: null, format: null, extent: X_TICK_OFFSET + line, overhang: 0 };

  if (widest > room && style.categoryLabels === "fit") {
    var wrapped = {};
    var fits = labels.every(function(label) {
      var lines = wrapLabel(label, room, width);
      wrapped[label] = lines;
      return lines !== null;
    });
    if (fits) {
      layout.wrap = wrapped;
      layout.extent = X_TICK_OFFSET + line * 2;
      layout.format = function(value) { return joinLines(wrapped[String(value)], value); };
    }
  }

  if (widest > room && !layout.wrap) {
    var sin = Math.sin(X_TICK_ANGLE * Math.PI / 180);
    var cos = Math.cos(X_TICK_ANGLE * Math.PI / 180);
    var budget = Math.max(X_TICK_OFFSET + line, X_TICK_MAX_SHARE * getChartHeight(chart));
    var maxWidth = Math.max(0, (budget - X_TICK_OFFSET - line * cos) / sin - X_TICK_ROTATED_NUDGE);
    var shown = {};
    labels.forEach(function(label) {
      shown[label] = trimToWidth(chart.plot, label, maxWidth, font);
    });
    var shownWidest = measureLabelWidth(chart.plot, labels.map(function(label) { return shown[label]; }), font, "x-label");
    var firstWidth = labels.length > 0 ? width(shown[labels[0]]) : 0;
    layout.rotate = true;
    layout.format = function(value) { var key = String(value); return key in shown ? shown[key] : key; };
    layout.extent = Math.ceil(X_TICK_OFFSET + (shownWidest + X_TICK_ROTATED_NUDGE) * sin + line * cos);
    layout.overhang = Math.ceil((firstWidth + X_TICK_ROTATED_NUDGE) * cos - band / 2);
  }

  chart.runtime = chart.runtime || {};
  chart.runtime.xTickLayout = { extent: layout.extent, overhang: layout.overhang };
  return layout;
}

// Greedy two-line word wrap within `room` px; a line that still overflows is
// abbreviated with an ellipsis. Null when a line would keep fewer than
// FIT_MIN_CHARS characters, which sends the label set on to rotation.
function wrapLabel(label, room, width) {
  if (width(label) <= room) {
    return [label];
  }
  var words = label.split(/\s+/);
  var first = words[0];
  var i = 1;
  while (i < words.length && width(first + " " + words[i]) <= room) {
    first += " " + words[i];
    i++;
  }
  if (width(first) > room) {
    first = abbreviate(first, room, width);
    if (first === null) {
      return null;
    }
  }
  var second = words.slice(i).join(" ");
  if (!second) {
    return [first];
  }
  if (width(second) > room) {
    second = abbreviate(second, room, width);
    if (second === null) {
      return null;
    }
  }
  return [first, second];
}

// Trims `text` with an ellipsis to fit `room`; null when that would leave fewer
// than FIT_MIN_CHARS characters.
function abbreviate(text, room, width) {
  var trimmed = text;
  while (trimmed.length > FIT_MIN_CHARS && width(trimmed + "…") > room) {
    trimmed = trimmed.slice(0, -1);
  }
  return width(trimmed + "…") > room ? null : trimmed.trimEnd() + "…";
}

function joinLines(lines, value) {
  return lines ? lines.join(" ") : String(value);
}

function trimToWidth(parent, label, maxWidth, font) {
  if (measureLabelWidth(parent, [label], font, "x-label") <= maxWidth) {
    return label;
  }
  var trimmed = label;
  while (trimmed.length > 1 && measureLabelWidth(parent, [trimmed + "…"], font, "x-label") > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed + "…";
}

// The bottom margin holds the x tick labels and, below them, the x-axis title or
// the inline legend. Size it from the measured tick extent (categoricalTickLayout)
// plus what sits under the labels. Same rules as fitLeftMargin: never below the
// configured value, never once setMargin() was called, measured against a stashed
// baseline so repeated renders converge.
export function fitBottomMargin(chart, state) {
  if (!state || !state.axesChart || !chart.plot || chart.config.sparkline) {
    return false;
  }
  if (chart.config.layout.marginSet) {
    return false;
  }
  if (chart.runtime.baseMarginBottom == null) {
    chart.runtime.baseMarginBottom = chart.config.layout.margin.bottom;
  }
  var tick = chart.runtime.xTickLayout;
  var extent = tick ? tick.extent : X_TICK_LEVEL_EXTENT;
  var suppressX = chart.options.suppressAxis && chart.options.suppressAxis.xAxis === true;
  var hasTitle = !!chart.options.xAxisLabel && !suppressX;
  // Before the legend has rendered once, assume a one-row inline legend.
  var legendRows = chart.runtime._inlineLegendRows == null ? 1 : chart.runtime._inlineLegendRows;
  var below = hasTitle ? X_TITLE_BAND : (legendRows > 0 ? X_LEGEND_BAND : X_BARE_BAND);
  if (legendRows > 1) {
    below += X_LEGEND_ROW;
  }
  var target = Math.max(chart.runtime.baseMarginBottom, Math.ceil(extent + below));
  if (target === chart.config.layout.margin.bottom) {
    return false;
  }
  chart.config.layout.margin.bottom = target;
  return true;
}

function normalizeTickLabels(labels) {
  if (!labels) {
    return null;
  }
  if (Array.isArray(labels)) {
    return labels.length > 0 ? labels.reduce(function(acc, entry) {
      if (entry && entry.position != null) {
        acc[normalizeTickKey(entry.position)] = entry.label;
      }
      return acc;
    }, {}) : null;
  }
  var normalized = {};
  Object.keys(labels).forEach(function(key) {
    normalized[normalizeTickKey(key)] = labels[key];
  });
  return Object.keys(normalized).length > 0 ? normalized : null;
}

function normalizeTickKey(value) {
  var numeric = +value;
  return Number.isFinite(numeric) ? String(numeric) : String(value);
}

function renderAxisTitles(chart) {
  if (!chart || !chart.plot) {
    return;
  }

  var plotWidth = chart.width - (chart.margin.left + chart.margin.right);
  var plotHeight = getChartHeight(chart) - (chart.margin.top + chart.margin.bottom);
  // Clamp so charts with an unusually small left margin are not pushed past
  // their own y tick labels (behaviour there is unchanged from the old 6px).
  var yTitleInset = Math.max(6, Math.min(Y_AXIS_TITLE_INSET, chart.margin.left - 6));
  var yTitleTransform = "translate(" + (-chart.margin.left + yTitleInset) + "," + (plotHeight / 2) + ") rotate(-90)";
  var xTitleData = chart.options.xAxisLabel && !(chart.options.suppressAxis && chart.options.suppressAxis.xAxis === true)
    ? [chart.options.xAxisLabel]
    : [];
  var yTitleData = chart.options.yAxisLabel && !(chart.options.suppressAxis && chart.options.suppressAxis.yAxis === true)
    ? [chart.options.yAxisLabel]
    : [];

  chart.plot.selectAll(".myIO-axis-title-x")
    .data(xTitleData)
    .join(
      function(enter) {
        return enter.append("text")
          .attr("class", "myIO-axis-title myIO-axis-title-x")
          .attr("text-anchor", "middle")
          .attr("x", plotWidth / 2)
          .attr("y", xAxisTitleY(chart, plotHeight))
          .text(function(d) { return d; });
      },
      function(update) {
        return update
          .attr("x", plotWidth / 2)
          .attr("y", xAxisTitleY(chart, plotHeight))
          .text(function(d) { return d; });
      },
      function(exit) { return exit.remove(); }
    );

  chart.plot.selectAll(".myIO-axis-title-y")
    .data(yTitleData)
    .join(
      function(enter) {
        return enter.append("text")
          .attr("class", "myIO-axis-title myIO-axis-title-y")
          .attr("text-anchor", "middle")
          .attr("transform", yTitleTransform)
          .text(function(d) { return d; });
      },
      function(update) {
        return update
          .attr("transform", yTitleTransform)
          .text(function(d) { return d; });
      },
      function(exit) { return exit.remove(); }
    );
}

function applyAxisStyles(axis, axisType) {
  axis.selectAll(".domain").attr("class", axisType + "-axis-line");
  axis.selectAll(".tick line").attr("class", axisType + "-grid");
  axis.selectAll("text").attr("class", axisType + "-label");
}

// Tick count for a continuous x axis: about one tick per 70px of plot width,
// between 2 and 10.
export function continuousXTickCount(plotWidth) {
  return Math.max(2, Math.min(10, Math.floor((plotWidth || 0) / 70)));
}

// Baseline of the x-axis title: near the bottom of the chart, lifted by
// chart.runtime._xTitleLift when the inline legend needs a second row.
export function xAxisTitleY(chart, plotHeight) {
  var lift = chart.runtime && chart.runtime._xTitleLift > 0 ? chart.runtime._xTitleLift : 0;
  return plotHeight + chart.margin.bottom - 16 - lift;
}

// Sets the x-axis title's lift and moves the title already on the chart.
export function setXAxisTitleLift(chart, lift) {
  if (!chart.runtime) chart.runtime = {};
  chart.runtime._xTitleLift = lift > 0 ? lift : 0;
  if (!chart.plot) return;
  var plotHeight = getChartHeight(chart) - (chart.margin.top + chart.margin.bottom);
  chart.plot.selectAll(".myIO-axis-title-x").attr("y", xAxisTitleY(chart, plotHeight));
}
