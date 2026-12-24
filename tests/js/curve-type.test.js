import * as d3 from "d3";
import { beforeEach, describe, expect, test } from "vitest";
import { getRenderer, registerBuiltInRenderers } from "../../inst/htmlwidgets/myIO/src/registry.js";

globalThis.d3 = Object.assign({}, d3);

const LAYERS = {
  bump: {
    mapping: { x_var: "q", y_var: "rank", group: "team" },
    data: [{ q: "Q1", rank: 1, team: "A" }, { q: "Q2", rank: 3, team: "A" }, { q: "Q3", rank: 2, team: "A" }]
  },
  radar: {
    mapping: { axis: "axis", value: "value" },
    data: [{ axis: "N", value: 4 }, { axis: "E", value: 2 }, { axis: "S", value: 4 }, { axis: "W", value: 1 }]
  }
};

function path(type, options) {
  document.body.innerHTML = "<svg><g></g></svg>";
  var chart = {
    dom: { chartArea: d3.select("g") },
    config: { scales: { colorScheme: { enabled: false } } },
    derived: { xScale: d3.scalePoint(["Q1", "Q2", "Q3"], [0, 200]), yScale: d3.scaleLinear([1, 3], [0, 100]) },
    options: { transition: { speed: 0 } },
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    width: 248,
    height: 248
  };
  getRenderer(type).render(chart, Object.assign({ id: "l1", label: "l1", color: "#4E79A7", options: options }, LAYERS[type]));
  d3.timerFlush();
  return document.querySelector(type === "bump" ? ".bump-line" : ".radar-polygon").getAttribute("d");
}

describe("curveType on bump and radar", function() {
  beforeEach(registerBuiltInRenderers);

  test("each type keeps its own curve when curveType is absent", function() {
    expect(path("bump")).toMatchInlineSnapshot(`"M0,0C50,0,50,100,100,100C150,100,150,50,200,50"`);
    expect(path("radar")).toMatchInlineSnapshot(`"M124,24L174,124L124,224L99,124Z"`);
  });

  test("bump draws straight and stepped lines", function() {
    expect(path("bump", { curveType: "linear" })).toBe("M0,0L100,100L200,50");
    expect(path("bump", { curveType: "stepAfter" })).toBe("M0,0L100,0L100,100L200,100L200,50");
  });

  test("radar's default is already linear, and a stepped outline still closes", function() {
    expect(path("radar", { curveType: "linear" })).toBe(path("radar"));
    expect(path("radar", { curveType: "stepAfter" }))
      .toBe("M124,24L174,24L174,124L124,124L124,224L99,224L99,124L124,124L124,24Z");
  });
});
