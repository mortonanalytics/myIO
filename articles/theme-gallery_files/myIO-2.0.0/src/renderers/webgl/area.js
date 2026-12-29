// WebGLArea: TRIANGLE_STRIP renderer. Pairs each point with a baseline vertex
// to form a filled area between the line and y = baseline.
//
// Contract: §Mark-spec enum (area).

import { WebGLStrip } from "./strip.js";

export class WebGLArea extends WebGLStrip {
  constructor(opts) {
    super(opts, { primitive: "triangle strip", alpha: 0.35 });
    // baseline is in data space; default to yScale.domain()[0]
    this.baseline = opts.baseline != null ? opts.baseline : null;
  }

  // Emit pairs: (x, y), (x, base), per data point.
  _vertices(points) {
    const fallback = this.baseline != null ? this.baseline : this.yScale.domain()[0];
    const flat = new Float64Array(points.length * 4);
    for (let i = 0; i < points.length; i++) {
      flat[i * 4] = points[i].x;
      flat[i * 4 + 1] = points[i].y;
      flat[i * 4 + 2] = points[i].x;
      flat[i * 4 + 3] = points[i].baseline != null ? points[i].baseline : fallback;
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
    const baseCol = table.getChild("baseline");
    for (let i = 0; i < len; i++) {
      pts[i] = {
        x: Number(xCol.get(i)),
        y: Number(yCol.get(i)),
        baseline: baseCol ? Number(baseCol.get(i)) : undefined
      };
    }
    return this.update(pts);
  }
}
