// WebGLStrip: the regl renderer behind WebGLLine and WebGLArea. One Float32Array
// VBO of [x, y] per vertex in clip space, drawn as a single strip. Subclasses
// give the primitive, the default opacity and the data-space vertices.

import { clipScale, toRgba } from "./plot-space.js";

export class WebGLStrip {
  constructor({ el, width, height, xScale, yScale, color }, { primitive, alpha }) {
    this.el = el;
    this.width = width;
    this.height = height;
    this.xScale = xScale;
    this.yScale = yScale;
    this.color = toRgba(color, alpha);
    this._primitive = primitive;
    this._ready = null;
    this._regl = null;
    this._destroyed = false;
  }

  // One canvas, however many updates arrive while regl is loading.
  _ensure() {
    if (!this._ready) this._ready = this._setup();
    return this._ready;
  }

  async _setup() {
    const reglMod = await import("regl");
    if (this._destroyed) return;
    const regl = reglMod.default || reglMod;
    const canvas = document.createElement("canvas");
    canvas.width = this.width;
    canvas.height = this.height;
    canvas.style.position = "absolute";
    canvas.style.top = "0";
    canvas.style.left = "0";
    canvas.style.pointerEvents = "none";
    this.el.appendChild(canvas);
    this._canvas = canvas;
    this._regl = regl({
      canvas,
      attributes: { antialias: true, preserveDrawingBuffer: true }
    });
    this._draw = this._regl({
      vert: `
        precision highp float;
        attribute vec2 position;
        void main() { gl_Position = vec4(position, 0.0, 1.0); }
      `,
      // The browser composites the canvas as premultiplied alpha.
      frag: `
        precision mediump float;
        uniform vec4 color;
        void main() { gl_FragColor = vec4(color.rgb * color.a, color.a); }
      `,
      attributes: { position: this._regl.prop("position") },
      uniforms: { color: this._regl.prop("color") },
      count: this._regl.prop("count"),
      primitive: this._primitive
    });
    this._buffer = this._regl.buffer({
      type: "float32",
      usage: "dynamic",
      length: 0
    });
  }

  async update(points) {
    if (this._destroyed) return;
    await this._ensure();
    if (this._destroyed) return;
    this._regl.poll(); // picks up a resized canvas
    this._regl.clear({ color: [0, 0, 0, 0], depth: 1 });
    if (!points || points.length === 0) return;
    const vertices = this._vertices(points);
    const toX = clipScale(this.xScale, false);
    const toY = clipScale(this.yScale, true);
    for (let i = 0; i < vertices.length; i += 2) {
      vertices[i] = toX(vertices[i]);
      vertices[i + 1] = toY(vertices[i + 1]);
    }
    this._buffer({ data: new Float32Array(vertices) });
    this._draw({
      position: this._buffer,
      color: this.color,
      count: vertices.length / 2
    });
  }

  // Resizing a canvas clears it: call update() with the rows to draw them again.
  resize(width, height) {
    this.width = width;
    this.height = height;
    if (this._canvas) {
      this._canvas.width = width;
      this._canvas.height = height;
    }
  }

  destroy() {
    this._destroyed = true;
    if (this._regl) {
      try {
        this._regl.destroy();
      } catch (_) {}
      this._regl = null;
    }
  }
}
