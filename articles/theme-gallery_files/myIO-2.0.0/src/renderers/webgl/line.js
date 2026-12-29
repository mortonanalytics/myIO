// WebGLLine: LINE_STRIP renderer. Single-series only for v1; multi-series via
// packed VBO + seriesId attribute is a follow-up.
//
// Contract: §Mark-spec enum (line), §Frontend file layout.

import { WebGLStrip } from "./strip.js";

export class WebGLLine extends WebGLStrip {
  constructor(opts) {
    super(opts, { primitive: "line strip", alpha: 1 });
  }

  _vertices(points) {
    const flat = new Float64Array(points.length * 2);
    for (let i = 0; i < points.length; i++) {
      flat[i * 2] = points[i].x;
      flat[i * 2 + 1] = points[i].y;
    }
    return flat;
  }

  async updateArrow(table) {
    if (!table || !table.getChild) return;
    const xCol = table.getChild("x");
    const yCol = table.getChild("y");
    if (!xCol || !yCol) return;
    const len = table.numRows || xCol.length;
    const pts = new Array(len);
    for (let i = 0; i < len; i++) {
      pts[i] = { x: Number(xCol.get(i)), y: Number(yCol.get(i)) };
    }
    return this.update(pts);
  }
}
