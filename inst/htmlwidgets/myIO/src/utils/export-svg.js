import { resolveCSSVariables } from "./resolve-css-vars.js";

// The bridge draws the plot beside the SVG. Keep the same stacking order
// in the exported copy (background, plots, axes and annotations).
function embedWebGL(svgNode, svgClone) {
  var container = svgNode.parentElement;
  if (!container) return;
  var canvases = container.querySelectorAll(":scope > .myIO-webgl-overlay canvas");
  if (!canvases.length) return;

  var bounds = svgNode.getBoundingClientRect();
  var background = svgClone.querySelector(":scope > rect.myIO-bg");
  var anchor = background ? background.nextSibling : svgClone.firstChild;
  canvases.forEach(function(canvas) {
    if (!canvas.width || !canvas.height) return;
    var overlay = canvas.closest(".myIO-webgl-overlay");
    // syncOverlayGeometry writes chart coordinates before CSS scaling.
    var geometry = ["left", "top", "width", "height"].map(function(key) {
      return parseFloat(overlay.style[key]);
    });
    if (!geometry.every(Number.isFinite)) {
      var plot = overlay.getBoundingClientRect();
      geometry = [plot.left - bounds.left, plot.top - bounds.top, plot.width, plot.height];
    }
    var image = svgNode.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "image");
    ["x", "y", "width", "height"].forEach(function(key, i) {
      image.setAttribute(key, geometry[i]);
    });
    image.setAttribute("preserveAspectRatio", "none");
    image.setAttribute("href", canvas.toDataURL("image/png"));
    svgClone.insertBefore(image, anchor);
  });
}

export function getSVGString(svgNode) {
  var svgClone = svgNode.cloneNode(true);
  var container = svgNode.parentNode || document.body;

  embedWebGL(svgNode, svgClone);
  svgClone.setAttribute("xlink", "http://www.w3.org/1999/xlink");
  if (container && typeof getComputedStyle === "function") {
    resolveCSSVariables(svgClone, container);
  }

  var cssStyleText = getCSSStyles(svgClone);
  appendCSS(cssStyleText, svgClone);

  var serializer = new XMLSerializer();
  var svgString = serializer.serializeToString(svgClone);
  svgString = svgString.replace(/(\w+)?:?xlink=/g, "xmlns:xlink=");
  svgString = svgString.replace(/NS\d+:href/g, "xlink:href");

  return svgString;

  function getCSSStyles(parentElement) {
    var selectorTextArr = collectSelectors(parentElement);

    var nodes = parentElement.getElementsByTagName("*");
    for (var i = 0; i < nodes.length; i++) {
      selectorTextArr = selectorTextArr.concat(collectSelectors(nodes[i]));
    }

    var extractedCSSText = "";
    for (var k = 0; k < document.styleSheets.length; k++) {
      var s = document.styleSheets[k];

      try {
        if (!s.cssRules) continue;
      } catch (e) {
        if (e.name !== "SecurityError") throw e;
        continue;
      }

      var cssRules = s.cssRules;

      for (var r = 0; r < cssRules.length; r++) {
        var rule = cssRules[r];
        if (rule.type === CSSRule.FONT_FACE_RULE || rule.selectorText === ":root") {
          extractedCSSText += rule.cssText;
          continue;
        }

        if (matchesRule(rule, parentElement, selectorTextArr)) {
          extractedCSSText += rule.cssText;
        }
      }
    }

    return extractedCSSText;

    function collectSelectors(node) {
      var selectors = [];
      if (node.id) {
        selectors.push("#" + node.id);
      }
      if (node.classList) {
        for (var c = 0; c < node.classList.length; c++) {
          selectors.push("." + node.classList[c]);
        }
      }
      return selectors;
    }

    function matchesRule(rule, rootNode, selectorList) {
      if (!rule.selectorText) {
        return false;
      }

      return rule.selectorText.split(",").some(function(selector) {
        var trimmed = selector.trim();
        if (selectorList.indexOf(trimmed) !== -1) {
          return true;
        }

        try {
          return !!rootNode.querySelector(trimmed);
        } catch (e) {
          return false;
        }
      });
    }
  }

  function appendCSS(cssText, element) {
    var styleElement = document.createElement("style");
    styleElement.setAttribute("type", "text/css");
    styleElement.innerHTML = cssText;
    var refNode = element.hasChildNodes() ? element.children[0] : null;
    element.insertBefore(styleElement, refNode);
  }
}

export function svgString2Image(svgString, width, height, format, callback) {
  var imageFormat = format || "png";
  var imgsrc =
    "data:image/svg+xml;base64," +
    btoa(unescape(encodeURIComponent(svgString)));

  var canvas = document.createElement("canvas");
  var context = canvas.getContext("2d");

  canvas.width = width;
  canvas.height = height;

  var image = new Image();
  image.onload = function() {
    context.clearRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    canvas.toBlob(function(blob) {
      var filesize = Math.round(blob.length / 1024) + " KB";
      if (callback) callback(blob, filesize, imageFormat);
    });
  };

  image.src = imgsrc;
}

export function downloadSVG(svgNode, filename) {
  var svgString = getSVGString(svgNode);
  var blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = filename || "chart.svg";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
