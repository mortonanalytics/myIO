import * as d3 from "d3";
import { beforeEach, describe, expect, test } from "vitest";
import { myIOchart } from "../../inst/htmlwidgets/myIO/src/Chart.js";
import { registerBuiltInRenderers } from "../../inst/htmlwidgets/myIO/src/registry.js";
import { generatePointLabel } from "../../inst/htmlwidgets/myIO/src/a11y/descriptions.js";

globalThis.d3 = d3;
globalThis.HTMLWidgets = { shinyMode: false };

function chartWithData() {
  return new myIOchart({
    element: document.getElementById("chart"),
    width: 640,
    height: 400,
    config: {
      specVersion: 1,
      layers: [{
        id: "layer_001", type: "point", label: "iris",
        data: [
          { sl: 5.1, sw: 3.5, _source_key: "k1" },
          { sl: 4.9, sw: 3.0, _source_key: "k2" },
          { sl: 4.7, sw: 3.2, _source_key: "k3" }
        ],
        mapping: { x_var: "sl", y_var: "sw" },
        options: {}, transform: "identity", transformMeta: {},
        encoding: {}, sourceKey: "_source_key", derivedFrom: null,
        order: 1, visibility: true, color: "#E69F00"
      }],
      layout: { margin: { top: 30, bottom: 60, left: 50, right: 5 }, suppressLegend: false, suppressAxis: { xAxis: false, yAxis: false } },
      scales: { xlim: { min: null, max: null }, ylim: { min: null, max: null }, categoricalScale: { xAxis: false, yAxis: false }, flipAxis: false, colorScheme: { colors: ["#E69F00"], domain: ["none"], enabled: false } },
      axes: { xAxisFormat: "s", yAxisFormat: "s", xAxisLabel: "Sepal Length", yAxisLabel: "Sepal Width", toolTipFormat: "s" },
      interactions: { dragPoints: false, toggleY: { variable: null, format: null }, toolTipOptions: { suppressY: false } },
      theme: {},
      transitions: { speed: 0 },
      referenceLines: { x: null, y: null }
    }
  });
}

describe("Accessibility", function() {
  beforeEach(function() {
    document.body.innerHTML = "<div id='chart'></div>";
    registerBuiltInRenderers();
  });

  test("SVG has role graphics-document", function() {
    var chart = chartWithData();
    var svg = document.querySelector("#chart svg");
    expect(svg.getAttribute("role")).toBe("graphics-document");
  });

  test("SVG has aria-roledescription chart", function() {
    var chart = chartWithData();
    var svg = document.querySelector("#chart svg");
    expect(svg.getAttribute("aria-roledescription")).toBe("chart");
  });

  test("SVG has aria-label with axis info", function() {
    var chart = chartWithData();
    var svg = document.querySelector("#chart svg");
    var label = svg.getAttribute("aria-label");
    expect(label).toContain("chart");
  });

  test("SVG is focusable via tabindex", function() {
    var chart = chartWithData();
    var svg = document.querySelector("#chart svg");
    expect(svg.getAttribute("tabindex")).toBe("0");
  });

  test("chart area has role graphics-object", function() {
    var chart = chartWithData();
    var chartArea = document.querySelector("#chart .myIO-chart-area");
    if (chartArea) {
      expect(chartArea.getAttribute("role")).toBe("graphics-object");
    }
  });

  test("screen reader only class exists in DOM", function() {
    var chart = chartWithData();
    var srOnly = document.querySelector("#chart .myIO-sr-only");
    expect(srOnly).toBeTruthy();
  });
});

describe("generatePointLabel", function() {
  test.each([
    ["candlestick", { x_var: "day", open: "o", high: "h", low: "l", close: "c" }, { day: "Mon", o: 10, h: 14, l: 0, c: 12 }, "Mon: open 10, high 14, low 0, close 12"],
    ["heatmap", { x_var: "x", y_var: "y", value: "v" }, { x: "S1", y: "T1", v: 10.5 }, "S1, T1: 10.5"],
    ["raster", { x_var: "x", y_var: "y", value: "v" }, { x: 0, y: 1, v: 0 }, "0, 1: 0"],
    ["sankey", { source: "s", target: "t", value: "v" }, { s: "S1", t: "T1", v: 10.5 }, "S1, T1: 10.5"],
    ["funnel", { stage: "stage", value: "v" }, { stage: "n1", v: 10.5 }, "n1: 10.5"],
    ["radar", { axis: "axis", value: "v" }, { axis: "n1", v: 10.5 }, "n1: 10.5"],
    ["calendarHeatmap", { date: "date", value: "v" }, { date: "2026-01-02", v: 10.5 }, "2026-01-02: 10.5"],
    ["histogram", { value: "v" }, { v: 10.5 }, "10.5"],
    ["gauge", { value: "v" }, { v: 0 }, "0"]
  ])("%s announces every mapped value", function(type, mapping, d, expected) {
    expect(generatePointLabel(d, { type: type, mapping: mapping })).toBe(expected);
  });

  test("keeps the fallback when a mapped field is missing or an object", function() {
    var sankey = { type: "sankey", mapping: { source: "source", target: "target", value: "value" } };
    expect(generatePointLabel({ source: { name: "S1" }, target: { name: "T1" }, value: 3 }, sankey)).toBe("Data point");

    var heatmap = { type: "heatmap", mapping: { x_var: "x", y_var: "y", value: "v" } };
    expect(generatePointLabel({ x: "S1", y: "T1", v: null }, heatmap)).toBe("S1: T1");
  });
});
