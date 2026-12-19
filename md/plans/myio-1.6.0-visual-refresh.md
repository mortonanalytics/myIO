# myIO 1.6.0 and pymyIO 0.8.0: the visual refresh release

All visual work goes into myIO's engine. pymyIO picks it up with an engine bump and exposes the same API.

## 1. Correctness fixes (first PR, myIO engine)
- Negative bars grow from zero, not from the bottom of the plot (`BarRenderer.js:56-73`).
- Layers added separately get distinct, stable colours, in both R (`addIoLayer.R:95-100`) and Python (`chart.py:1298-1301`).
- Bars keep their category and colour across sorts and updates: join by key, not by index.
- Margins come from measured text, so on mobile the title, category labels and legend no longer clip or overlap (`src/layout/scaffold.js:124`, `src/layout/axes.js:61-73`).
- `setTheme.R:87`: duplicate CSS property names no longer serialize with a `.1` suffix, so overrides apply.

## 2. A new `modern` theme as the default (the current look stays as `classic`)
- Deep blue primary `#2563A6`, with ordered palettes for one series, two series and many. Okabe–Ito stays available.
- Light solid horizontal gridlines; vertical gridlines off by default.
- Lines 2.25 px on desktop and 1.75 px on mobile, linear by default with smoothing opt-in.
- Small markers for sparse data, markers on hover only for dense data.
- Bar spacing of 18–22% and a 3 px radius on the outer corners.
- System sans-serif, a stronger title, quieter ticks.
- A compact inline legend, direct labels where they fit, and subtle contextual chart controls.
- On mobile, labels are measured, then wrapped, then abbreviated, and rotated only as a last resort.
- Relevant files: `style.css:15-63`, `src/utils/responsive.js:11-23`, `src/layout/axes.js:61-101`, `src/renderers/LineRenderer.js:54-57`.

## 3. One styling API, identical in R and Python
- New setters `setGrid`, `setLineStyle`, `setLegend` and `setAnimation` in R, and the matching `set_*` methods in Python. Both wrappers produce identical config JSON.
- Precedence is defined once, in the engine: library defaults → named theme → chart overrides → layer overrides → interaction state.
- Reusable theme objects and session-wide defaults.

## 4. Animation
- Separate timings: line and area entry 450 ms, bar entry 350 ms (slight stagger), scatter 250 ms, donut 450 ms, data update 250 ms, sort 350 ms, legend toggle 250 ms, hover 100 ms, exit 150 ms, resize 0 ms.
- Total stagger capped at 100 ms; a 100-bar chart now takes 2.98 s to settle.
- Four presets: none, subtle, smooth (the default) and presentation.
- Stable data keys, interruptible transitions, axes and marks moving together, reduced motion respected everywhere. No hardcoded 500 ms exits. Python gets the full `set_animation` (today it has speed only, `chart.py:1692-1694`); R extends `setTransition.R`.

## 5. Per chart type (as time allows within the release)
- Line: endpoint labels and a shared crosshair. Bar: optional value labels.
- Scatter: density-aware opacity and radius. Area: a lower fill with a clear boundary line.
- Histogram: minimal bin gaps. Box and violin: stronger medians. Heatmap: perceptually uniform scales and a continuous legend.
- Donut: a centre statistic. Treemap: hierarchical padding. Forecast: nested translucent intervals.

## Done when
- Captures of every chart type at 640 px and 360 px, before and after, under md/review/.
- A visual regression check on those captures, run locally.
- R tests, the JS tests and the pymyIO tests pass. R CMD check --as-cran is clean. R and Python configs match.
- NEWS and CHANGELOG explain the default change and how to get `classic` back.
- myIO 1.6.0 and pymyIO 0.8.0 are ready to submit. Submitting to CRAN and PyPI is the maintainer's call.
