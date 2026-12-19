import * as d3 from "d3";
import { beforeEach, describe, expect, test } from "vitest";
import { myIOchart } from "../../inst/htmlwidgets/myIO/src/Chart.js";
import { registerBuiltInRenderers } from "../../inst/htmlwidgets/myIO/src/registry.js";

globalThis.d3 = d3;
globalThis.HTMLWidgets = { shinyMode: false };

// These tests let transitions run to their end. d3-interpolate parses SVG
// transforms through SVGElement.transform.baseVal, which jsdom lacks; an
// unconsolidated list is d3's identity transform.
if (!("transform" in SVGElement.prototype)) {
  Object.defineProperty(SVGElement.prototype, "transform", {
    get: function() { return { baseVal: { consolidate: function() { return null; } } }; }
  });
}

function settle() {
  return new Promise(function(resolve) { setTimeout(resolve, 60); });
}

function barConfig(data, extra) {
  var config = {
    specVersion: 1,
    sparkline: false,
    layers: [{
      id: "layer_001", type: "bar", label: "vals", data: data,
      mapping: { x_var: "cat", y_var: "val" }, options: { barSize: "large" },
      transform: "identity", transformMeta: {}, encoding: {}, sourceKey: "_source_key",
      derivedFrom: null, order: 1, visibility: true, color: "#4E79A7"
    }],
    layout: { margin: { top: 30, bottom: 60, left: 50, right: 5 }, suppressLegend: false, suppressAxis: { xAxis: false, yAxis: false } },
    scales: { xlim: { min: null, max: null }, ylim: { min: null, max: null }, categoricalScale: { xAxis: true, yAxis: false }, flipAxis: false, colorScheme: { colors: ["#E69F00"], domain: ["none"], enabled: false } },
    axes: { xAxisFormat: "s", yAxisFormat: "s", xAxisLabel: null, yAxisLabel: null, toolTipFormat: "s" },
    interactions: { dragPoints: false, toggleY: { variable: null, format: null }, toolTipOptions: { suppressY: false } },
    theme: {},
    transitions: { speed: 0 },
    referenceLines: { x: null, y: null }
  };
  return Object.assign(config, extra);
}

function render(config, width) {
  return new myIOchart({ element: document.getElementById("chart"), width: width || 400, height: 300, config: config });
}

function barFor(cat) {
  return Array.from(document.querySelectorAll(".tag-bar-chart-vals")).find(function(node) {
    return node.__data__.cat === cat;
  });
}

// A vertical bar path runs "M x,base V ... Q x,end ...": the value-axis pixel of
// its baseline and of its value end.
function barSpan(node) {
  var numbers = node.getAttribute("d").match(/-?\d+(\.\d+)?(e-?\d+)?/g).map(Number);
  return { base: numbers[1], end: numbers[4] };
}

describe("bar correctness", function() {
  beforeEach(function() {
    document.body.innerHTML = "<div id='chart'></div>";
    registerBuiltInRenderers();
  });

  test("a negative bar hangs from zero instead of rising from the plot bottom", async function() {
    var chart = render(barConfig([{ cat: "A", val: 10 }, { cat: "B", val: -5 }]));
    await settle();

    var zero = chart.yScale(0);
    var negative = barSpan(barFor("B"));
    expect(negative.base).toBeCloseTo(zero, 6);
    expect(negative.end).toBeCloseTo(chart.yScale(-5), 6);
    var positive = barSpan(barFor("A"));
    expect(positive.base).toBeCloseTo(zero, 6);
    expect(positive.end).toBeCloseTo(chart.yScale(10), 6);
  });

  test("a re-sorted update keeps each bar element with its category", async function() {
    var chart = render(barConfig([{ cat: "A", val: 1 }, { cat: "B", val: 2 }, { cat: "C", val: 3 }]));
    await settle();
    var before = { A: barFor("A"), B: barFor("B"), C: barFor("C") };

    var config = barConfig([{ cat: "C", val: 3 }, { cat: "A", val: 1 }, { cat: "B", val: 2 }]);
    chart.updateChart(config);
    await settle();

    ["A", "B", "C"].forEach(function(cat) {
      expect(barFor(cat)).toBe(before[cat]);
    });
  });
});

describe("measured margins", function() {
  beforeEach(function() {
    document.body.innerHTML = "<div id='chart'></div>";
    registerBuiltInRenderers();
  });

  var LONG = ["North America", "Western Europe", "Asia Pacific", "Latin America", "Middle East & Africa"];

  test("category labels too wide for their band rotate and the bottom margin grows to hold them", async function() {
    var config = barConfig(LONG.map(function(cat, i) { return { cat: cat, val: i + 1 }; }));
    config.axes.xAxisLabel = "Region";
    var chart = render(config, 360);
    await settle();

    var labels = document.querySelectorAll(".x-axis .tick text");
    expect(labels[0].getAttribute("transform")).toContain("rotate(-45)");
    expect(chart.config.layout.margin.bottom).toBeGreaterThan(60);
    // The first label runs left from its tick; the left margin must hold it.
    expect(chart.config.layout.margin.left).toBeGreaterThanOrEqual(chart.runtime.xTickLayout.overhang);
  });

  test("category labels that fit stay level and leave the margin alone", async function() {
    var chart = render(barConfig([{ cat: "A", val: 1 }, { cat: "B", val: 2 }]), 640);
    await settle();

    var label = document.querySelector(".x-axis .tick text");
    expect(label.getAttribute("transform")).toBe(null);
    expect(chart.config.layout.margin.bottom).toBe(60);
  });

  test("a title wrapped onto two lines pushes the plot down", async function() {
    var config = barConfig([{ cat: "A", val: 1 }]);
    config.title = "Year-over-year growth by region across all markets";
    var chart = render(config, 360);
    await settle();

    expect(document.querySelectorAll(".myIO-chart-title tspan").length).toBe(2);
    expect(chart.config.layout.margin.top).toBeGreaterThanOrEqual(53);
  });
});
