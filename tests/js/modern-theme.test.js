import * as d3 from "d3";
import { beforeEach, describe, expect, test } from "vitest";
import { myIOchart } from "../../inst/htmlwidgets/myIO/src/Chart.js";
import { registerBuiltInRenderers } from "../../inst/htmlwidgets/myIO/src/registry.js";
import { applyThemePalette, resolveThemeStyle } from "../../inst/htmlwidgets/myIO/src/theme/themes.js";
import { spreadVertically } from "../../inst/htmlwidgets/myIO/src/layout/end-labels.js";

globalThis.d3 = d3;
globalThis.HTMLWidgets = { shinyMode: false };

// The bar test lets transitions finish; jsdom lacks SVGElement.transform, which
// d3-interpolate reads (an unconsolidated list is the identity transform).
if (!("transform" in SVGElement.prototype)) {
  Object.defineProperty(SVGElement.prototype, "transform", {
    get: function() { return { baseVal: { consolidate: function() { return null; } } }; }
  });
}

function layer(type, label, data, mapping, extra) {
  return Object.assign({
    id: "layer_" + label, type: type, label: label, data: data, mapping: mapping,
    options: { barSize: "large" }, transform: "identity", transformMeta: {}, encoding: {},
    sourceKey: "_source_key", derivedFrom: null, order: 1, visibility: true, color: "#E69F00"
  }, extra);
}

function config(layers, theme, categorical) {
  return {
    specVersion: 1, sparkline: false, layers: layers,
    layout: { margin: { top: 30, bottom: 60, left: 50, right: 5 }, suppressLegend: false, suppressAxis: { xAxis: false, yAxis: false } },
    scales: { xlim: { min: null, max: null }, ylim: { min: null, max: null }, categoricalScale: { xAxis: !!categorical, yAxis: false }, flipAxis: false, colorScheme: { colors: ["#E69F00"], domain: ["none"], enabled: false } },
    axes: { xAxisFormat: "s", yAxisFormat: "s", xAxisLabel: null, yAxisLabel: null, toolTipFormat: "s" },
    interactions: { dragPoints: false, toggleY: { variable: null, format: null }, toolTipOptions: { suppressY: false } },
    theme: theme ? { name: theme, mode: null, preset: null, values: {} } : {},
    transitions: { speed: 0 },
    referenceLines: { x: null, y: null }
  };
}

function render(cfg, width) {
  return new myIOchart({ element: document.getElementById("chart"), width: width || 640, height: 300, config: cfg });
}

function series(n, offset) {
  var rows = [];
  for (var i = 0; i < n; i++) rows.push({ x: i, y: i + (offset || 0) });
  return rows;
}

describe("theme resolution", function() {
  test("classic keeps the pre-1.6.0 look and modern carries the refresh values", function() {
    var classic = resolveThemeStyle("classic");
    expect(classic.lineWidth).toEqual([3, 1]);
    expect(classic.grid).toEqual({ x: true, y: true, behind: false });
    expect(classic.palette).toBe(null);

    var modern = resolveThemeStyle("modern");
    expect(modern.palette[0]).toBe("#2563A6");
    expect(modern.lineWidth).toEqual([2.25, 1.75]);
    expect(modern.curve).toBe("linear");
    expect(modern.grid.x).toBe(false);
    expect(modern.bar.radius).toBe(3);
    expect(modern.bar.padding).toBeGreaterThanOrEqual(0.18);
    expect(modern.bar.padding).toBeLessThanOrEqual(0.22);
  });

  test("an unknown theme name falls back to classic", function() {
    expect(resolveThemeStyle("nope").name).toBe("classic");
  });
});

describe("modern palette", function() {
  test("defaulted colours take the same slot of the modern palette; passed colours stay", function() {
    var cfg = config([
      layer("line", "a", [], {}, { color: "#E69F00", colorAuto: true }),
      layer("line", "b", [], {}, { color: "#56B4E9", colorAuto: true }),
      layer("line", "c", [], {}, { color: "#E69F00" }),
      layer("donut", "d", [], {}, { color: ["#E69F00", "#56B4E9"], colorAuto: true })
    ], "modern");
    applyThemePalette(cfg);
    var modern = resolveThemeStyle("modern").palette;
    expect(cfg.layers[0].color).toBe(modern[0]);
    expect(cfg.layers[1].color).toBe(modern[1]);
    expect(cfg.layers[2].color).toBe("#E69F00");
    expect(cfg.layers[3].color).toEqual([modern[0], modern[1]]);

    applyThemePalette(cfg);
    expect(cfg.layers[0].color).toBe(modern[0]);
  });

  test("classic leaves defaulted colours alone", function() {
    var cfg = config([layer("line", "a", [], {}, { colorAuto: true })], "classic");
    applyThemePalette(cfg);
    expect(cfg.layers[0].color).toBe("#E69F00");
  });
});

describe("modern rendering", function() {
  beforeEach(function() {
    document.body.innerHTML = "<div id='chart'></div>";
    registerBuiltInRenderers();
  });

  test("dense lines drop their vertex markers and sparse lines keep small ones", function() {
    render(config([layer("line", "dense", series(200), { x_var: "x", y_var: "y" })], "modern"));
    expect(document.querySelectorAll("circle.tag-point-chart-dense").length).toBe(0);

    document.body.innerHTML = "<div id='chart'></div>";
    render(config([layer("line", "sparse", series(8), { x_var: "x", y_var: "y" })], "modern"));
    expect(document.querySelectorAll("circle.tag-point-chart-sparse").length).toBe(8);
  });

  test("classic keeps a marker on every vertex", function() {
    render(config([layer("line", "dense", series(200), { x_var: "x", y_var: "y" })], "classic"));
    expect(document.querySelectorAll("circle.tag-point-chart-dense").length).toBe(200);
  });

  test("bars leave the theme's padding in the band and round only their value end", async function() {
    var chart = render(config([layer("bar", "v", [{ c: "A", y: 4 }, { c: "B", y: 2 }], { x_var: "c", y_var: "y" })], "modern", true));
    await new Promise(function(resolve) { setTimeout(resolve, 60); });
    var band = (chart.width - (chart.margin.left + chart.margin.right)) / 2;
    var d = document.querySelector(".tag-bar-chart-v").getAttribute("d");
    var n = d.match(/-?\d+(\.\d+)?/g).map(Number);
    // "M x,base V inner Q x,end x+r,end H x+t-r Q x+t,end ..."
    expect(n[8] - n[0]).toBeCloseTo(band * (1 - resolveThemeStyle("modern").bar.padding), 6);
    expect(n[5] - n[0]).toBeCloseTo(3, 6);
    // The baseline end has square corners: the path returns straight to base.
    expect(d.endsWith("V" + n[1] + "Z")).toBe(true);
  });

  test("vertical gridlines are off", function() {
    render(config([layer("line", "a", series(8), { x_var: "x", y_var: "y" })], "modern"));
    var xGrid = document.querySelector(".x-axis .x-grid");
    expect(+xGrid.getAttribute("y2")).toBe(0);
    expect(+document.querySelector(".y-axis .y-grid").getAttribute("x2")).not.toBe(0);
  });

  test("two lines get direct labels at their ends and the right margin holds them", function() {
    var chart = render(config([
      layer("line", "Revenue", series(8), { x_var: "x", y_var: "y" }),
      layer("line", "Cost", series(8, -3), { x_var: "x", y_var: "y" })
    ], "modern"));
    var labels = Array.from(document.querySelectorAll(".myIO-end-label")).map(function(n) { return n.textContent; });
    expect(labels.sort()).toEqual(["Cost", "Revenue"]);
    expect(chart.config.layout.margin.right).toBeGreaterThan(5);
  });

  test("long category labels wrap onto two lines before they rotate", function() {
    var data = ["North America", "Western Europe", "Asia Pacific", "Latin America"].map(function(c, i) { return { c: c, y: i + 1 }; });
    render(config([layer("bar", "v", data, { x_var: "c", y_var: "y" })], "modern", true), 420);
    var first = document.querySelector(".x-axis .tick text");
    expect(first.querySelectorAll("tspan").length).toBe(2);
    expect(first.getAttribute("transform")).toBe(null);
  });
});

describe("end-label spacing", function() {
  test("labels closer than the spacing are pushed apart within the plot", function() {
    var items = spreadVertically([{ y: 100 }, { y: 102 }, { y: 199 }], 14, 0, 200);
    expect(items[1].y - items[0].y).toBeGreaterThanOrEqual(14);
    expect(items[2].y).toBeLessThanOrEqual(200);
    expect(items[2].y - items[1].y).toBeGreaterThanOrEqual(14);
  });
});
