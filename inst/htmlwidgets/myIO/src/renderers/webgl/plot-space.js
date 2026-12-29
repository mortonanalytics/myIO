// Shared by the WebGL renderers: data units to clip space, and layer colors to
// the RGBA arrays shaders take.

// Maps a linear d3 scale's data units onto [-1, 1], left to right or bottom to
// top. Done here in double precision: a Float32 cannot hold an epoch time in ms.
export function clipScale(scale, vertical) {
  const domain = scale.domain();
  const range = scale.range();
  // SVG y grows downward, so an ordinary y range runs from high to low.
  const flipped = vertical ? range[1] > range[0] : range[1] < range[0];
  const lo = flipped ? domain[1] : domain[0];
  const hi = flipped ? domain[0] : domain[1];
  return (value) => (value - lo) / (hi - lo) * 2 - 1;
}

export function toRgba(color, alpha) {
  if (Array.isArray(color)) return color;
  const c = color ? d3.rgb(color) : null;
  return c && Number.isFinite(c.r)
    ? [c.r / 255, c.g / 255, c.b / 255, c.opacity * alpha]
    : [0.13, 0.45, 0.70, alpha]; // steel blue
}
