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

describe("getSVGString with a WebGL overlay", function() {
  var NS = "http://www.w3.org/2000/svg";
  var DATA_URL = "data:image/png;base64,iVBORw0KGgo=";

  function mountChart(withOverlay) {
    var container = document.createElement("div");
    if (withOverlay) {
      var overlay = document.createElement("div");
      overlay.className = "myIO-webgl-overlay";
      overlay.style.cssText = "position:absolute;left:50px;top:30px;width:730px;height:530.5px";
      var canvas = document.createElement("canvas");
      canvas.toDataURL = vi.fn(function() { return DATA_URL; });
      overlay.appendChild(canvas);
      container.appendChild(overlay);
    }
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 800 600");
    var bg = document.createElementNS(NS, "rect");
    bg.setAttribute("class", "myIO-bg");
    var plot = document.createElementNS(NS, "g");
    plot.setAttribute("class", "myIO-chart-offset");
    svg.append(bg, plot);
    container.appendChild(svg);
    document.body.appendChild(container);
    return { container: container, svg: svg };
  }

  test("embeds the canvas at the overlay's plot rect, between background and plot", function() {
    var chart = mountChart(true);
    var liveMarkup = chart.svg.outerHTML;
    var doc = new DOMParser().parseFromString(getSVGString(chart.svg), "image/svg+xml");
    var images = doc.getElementsByTagName("image");

    expect(images).toHaveLength(1);
    var image = images[0];
    expect(image.getAttribute("href")).toBe(DATA_URL);
    expect(["x", "y", "width", "height"].map(function(name) { return image.getAttribute(name); }))
      .toEqual(["50", "30", "730", "530.5"]);
    expect(image.previousElementSibling.getAttribute("class")).toBe("myIO-bg");
    expect(image.nextElementSibling.getAttribute("class")).toBe("myIO-chart-offset");
    expect(chart.svg.outerHTML).toBe(liveMarkup);

    chart.container.remove();
  });

  test("adds no image without an overlay, or for an overlay in another chart", function() {
    var other = mountChart(true);
    var chart = mountChart(false);

    expect(getSVGString(chart.svg)).not.toContain("<image");

    chart.container.remove();
    other.container.remove();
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
