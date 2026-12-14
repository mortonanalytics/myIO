import * as d3 from "d3";
import { beforeEach, describe, expect, test } from "vitest";
import { myIOchart } from "../../inst/htmlwidgets/myIO/src/Chart.js";
import { registerBuiltInRenderers } from "../../inst/htmlwidgets/myIO/src/registry.js";

globalThis.d3 = Object.assign({}, d3);
globalThis.HTMLWidgets = { shinyMode: false };

// The shape R's build_tree() sends for the vignette example
// (mtcars, level_1 = "vs", level_2 = "cyl"): root > vs > cyl > rows.
function mtcarsTree() {
  var counts = { "0": { "4": 1, "6": 3, "8": 14 }, "1": { "4": 10, "6": 4 } };
  return {
    name: "cars",
    children: Object.keys(counts).map(function(vs) {
      return {
        name: vs,
        children: Object.keys(counts[vs]).map(function(cyl) {
          var rows = [];
          for (var i = 0; i < counts[vs][cyl]; i++) rows.push({ vs: +vs, cyl: +cyl, mpg: 20 + i });
          return { name: cyl, children: rows };
        })
      };
    })
  };
}

function render(mapping) {
  document.body.innerHTML = "<div id='chart'></div>";
  var layer = {
    id: "layer_001", type: "treemap", label: "cars", data: mtcarsTree(), mapping: mapping, options: {},
    transform: "identity", transformMeta: {}, encoding: {}, sourceKey: "_source_key",
    derivedFrom: null, order: 1, visibility: true, color: ["#E69F00", "#56B4E9"]
  };
  new myIOchart({
    element: document.getElementById("chart"), width: 400, height: 300,
    config: {
      specVersion: 1,
      layers: [layer],
      layout: { margin: { top: 30, bottom: 60, left: 50, right: 5 }, suppressLegend: false, suppressAxis: { xAxis: false, yAxis: false } },
      scales: { xlim: { min: null, max: null }, ylim: { min: null, max: null }, categoricalScale: { xAxis: false, yAxis: false }, flipAxis: false, colorScheme: { colors: ["#E69F00"], domain: ["none"], enabled: false } },
      axes: { xAxisFormat: "s", yAxisFormat: "s", xAxisLabel: null, yAxisLabel: null, toolTipFormat: "s" },
      interactions: { dragPoints: false, toggleY: { variable: null, format: null }, toolTipOptions: { suppressY: false } },
      theme: {},
      transitions: { speed: 0 },
      referenceLines: { x: null, y: null }
    }
  });
  d3.timerFlush();
}

function tiles() {
  return Array.from(document.querySelectorAll("g.root")).map(function(g) {
    var datum = d3.select(g).datum();
    var rect = g.querySelector("rect");
    return { datum: datum, area: (+rect.getAttribute("width")) * (+rect.getAttribute("height")) };
  });
}

function hover(node) {
  node.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  return {
    title: document.querySelector(".toolTipTitle").textContent,
    items: Array.from(document.querySelectorAll(".toolTipItem")).map(function(row) { return row.textContent; })
  };
}

describe("treemap without y_var (#246)", function() {
  beforeEach(function() {
    registerBuiltInRenderers();
  });

  test("draws 2 parents and 5 count-sized leaves with non-zero area", function() {
    render({ level_1: "vs", level_2: "cyl" });
    var cells = tiles();
    expect(cells.length).toBe(5);
    cells.forEach(function(c) { expect(c.area).toBeGreaterThan(0); });

    var parents = new Set(cells.map(function(c) { return c.datum.parent.data.name; }));
    expect(Array.from(parents).sort()).toEqual(["0", "1"]);

    var byId = {};
    cells.forEach(function(c) { byId[c.datum.data.id] = c.datum.value; });
    expect(byId).toEqual({ "cars.0.4": 1, "cars.0.6": 3, "cars.0.8": 14, "cars.1.4": 10, "cars.1.6": 4 });
  });

  test("the tooltip labels the value n", function() {
    render({ level_1: "vs", level_2: "cyl" });
    var big = tiles().filter(function(c) { return c.datum.data.id === "cars.0.8"; })[0];
    var tip = hover(document.getElementById("cars.0.8").parentNode);
    expect(big.datum.value).toBe(14);
    expect(tip.title).toBe("vs: 0, cyl: 8");
    expect(tip.items).toEqual(["n14"]);
  });

  test("with y_var, rows stay the leaves and are sized by y_var", function() {
    render({ level_1: "vs", level_2: "cyl", y_var: "mpg" });
    var cells = tiles();
    expect(cells.length).toBe(32);
    cells.forEach(function(c) {
      expect(c.area).toBeGreaterThan(0);
      expect(c.datum.value).toBe(c.datum.data.mpg);
    });
  });
});
