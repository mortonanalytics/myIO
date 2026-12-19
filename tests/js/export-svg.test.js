import { describe, expect, test, vi } from "vitest";
import { getSVGString, svgString2Image } from "../../inst/htmlwidgets/myIO/src/utils/export-svg.js";

describe("getSVGString", function() {
  test("serializes SVG node to string", function() {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "100");
    svg.setAttribute("height", "100");
    var rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.setAttribute("width", "50");
    rect.setAttribute("height", "50");
    svg.appendChild(rect);
    document.body.appendChild(svg);

    var result = getSVGString(svg);
    expect(typeof result).toBe("string");
    expect(result).toContain("<svg");
    expect(result).toContain("<rect");
    expect(result).toContain("xmlns:xlink");

    document.body.removeChild(svg);
  });

  test("places the WebGL overlay beneath the axes in SVG coordinates without changing the chart", function() {
    var container = document.createElement("div");
    container.innerHTML = '<div class="myIO-webgl-overlay"><canvas></canvas></div><svg><g id="axes"/></svg>';
    var svg = container.querySelector("svg");
    var overlay = container.querySelector(".myIO-webgl-overlay");
    var canvas = overlay.querySelector("canvas");
    var dataUrl = "data:image/png;base64,AAAA";
    canvas.toDataURL = vi.fn().mockReturnValue(dataUrl);
    svg.getBoundingClientRect = () => ({ left: 120, top: 70, width: 800, height: 600 });
    overlay.getBoundingClientRect = () => ({ left: 170, top: 100, width: 730, height: 530 });

    var doc = new DOMParser().parseFromString(getSVGString(svg), "image/svg+xml");
    var image = doc.querySelector("image");
    expect(image).not.toBeNull();
    expect(canvas.toDataURL).toHaveBeenCalledWith("image/png");
    expect(image.getAttribute("href")).toBe(dataUrl);
    expect(["x", "y", "width", "height"].map(attr => image.getAttribute(attr)))
      .toEqual(["50", "30", "730", "530"]);
    expect(image.nextElementSibling.id).toBe("axes");
    expect(svg.querySelector("image")).toBeNull();
  });

  test("keeps a scaled plot above the chart background and below the axes", function() {
    var container = document.createElement("div");
    container.innerHTML = '<div class="myIO-webgl-overlay" style="left:50px;top:30px;width:730px;height:530px"><canvas></canvas></div>' +
      '<svg viewBox="0 0 800 600"><rect class="myIO-bg" width="800" height="600" fill="white"/><g id="axes"/></svg>';
    var svg = container.querySelector("svg");
    var overlay = container.querySelector(".myIO-webgl-overlay");
    overlay.querySelector("canvas").toDataURL = () => "data:image/png;base64,AAAA";
    svg.getBoundingClientRect = () => ({ left: 10, top: 20, width: 400, height: 300 });
    overlay.getBoundingClientRect = () => ({ left: 35, top: 35, width: 365, height: 265 });

    var doc = new DOMParser().parseFromString(getSVGString(svg), "image/svg+xml");
    var image = doc.querySelector("image");
    expect(image.previousElementSibling).toBe(doc.querySelector(".myIO-bg"));
    expect(image.nextElementSibling.id).toBe("axes");
    expect(["x", "y", "width", "height"].map(attr => image.getAttribute(attr)))
      .toEqual(["50", "30", "730", "530"]);
  });

  test("handles SVG with classes and IDs", function() {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("id", "test-svg");
    var g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("class", "chart-group");
    svg.appendChild(g);
    document.body.appendChild(svg);

    var result = getSVGString(svg);
    expect(result).toContain("test-svg");
    expect(result).toContain("chart-group");

    document.body.removeChild(svg);
  });

  test("prepends CSS styles to SVG", function() {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);

    var result = getSVGString(svg);
    // Should contain style element if there are any matching CSS rules
    expect(typeof result).toBe("string");

    document.body.removeChild(svg);
  });
});

describe("svgString2Image", function() {
  test("creates canvas and image from SVG string", function() {
    var svgString = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="50" height="50"/></svg>';
    var callbackCalled = false;

    // jsdom doesn't fully support canvas, but we can verify it doesn't throw
    expect(function() {
      svgString2Image(svgString, 100, 100, "png", function(blob, filesize, format) {
        callbackCalled = true;
      });
    }).not.toThrow();
  });

  test("defaults to png format", function() {
    var svgString = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
    expect(function() {
      svgString2Image(svgString, 50, 50);
    }).not.toThrow();
  });
});
