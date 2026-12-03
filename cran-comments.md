## Resubmission

This resubmits 1.5.0 after the automatic pre-tests (2026-12-03) reported:

- Possibly misspelled words in DESCRIPTION: "myDAR" is now quoted as a software
  name; "georeferenced" and "orthophoto" are reworded.
- Detritus in the temp directory ('calibre-*', Debian): the example for
  mydar_dashboard() auto-printed a browsable HTML page, which opened the system
  HTML viewer (calibre on the Debian check machine). The example now assigns the
  page and prints it only if interactive(). A full R CMD check --as-cran
  --run-donttest with R_BROWSER pointed at a logger records no browser calls and
  leaves nothing in the temp directory.

inst/COPYRIGHTS and Authors@R now also credit three bundled JavaScript
libraries that were missing: regl and regl-scatterplot (MIT) and Apache Arrow
(Apache-2.0, with its NOTICE line).

## Update

This is an update from myIO 1.4.0, the version currently on CRAN. Version 1.5.0
adds backward-compatible features: new `raster`, `image`, `pointcloud` (WebGL)
and `field` chart types, `setEqualAspect()`, `updateMyIOOptions()` for Shiny,
and readers and views for myDAR walk outputs (`read_mydar_walk()` and the
`mydar_*_view()` functions), with a bundled example walk. It also fixes the
`"server"` engine in Shiny, binds tooltips and the Shiny rollover input for every
chart type that declares element hover, and makes several marks follow the theme
in dark mode.

No exported function, argument or default is removed or renamed. The new readers
need rlas, terra and sf, which are in Suggests and checked with
requireNamespace().

## R CMD check results

0 errors | 0 warnings | 1 note

The NOTE is produced only by the local macOS check: the installed HTML Tidy is
older than the version R recommends, so the HTML manual is not validated there.
The GitHub Actions checks do not report it.

## Test environments

- local: macOS 27.2.1 (R 4.5.0), R CMD check --as-cran
- GitHub Actions: ubuntu-latest (devel, release, oldrel-1), windows-latest
  (release), macos-latest (release): all R CMD check --as-cran

## Notes for the reviewer

myIO differs from existing interactive-visualization packages (plotly,
echarts4r, highcharter, r2d3) by computing statistical transforms (confidence
intervals, regression fits, pairwise significance tests, uncertainty
visualizations) in R and rendering them as composable D3.js layers. It also
ships a machine-readable chart specification schema and validators so that
large language model agents can author and verify charts.

The tarball is 4.7 MB and the package installs to 7.6 MB. Two subdirectories are
over 1 MB:

- `extdata/` (2.6 MB) holds one compressed binary file: 500,000 points of a real
  iPhone LiDAR walk, which `mydar_iphone_cloud()` reads for the examples and
  vignette of the point cloud viewer. The 6,000-point `mydar_iphone_walk`
  dataset covers the tests; the larger cloud is what shows the viewer at a
  realistic density.
- `htmlwidgets/` (2.7 MB) holds the widget engine (`myIOapi.js`, bundled from
  the JavaScript source shipped beside it in `myIO/src/`) and the minified
  libraries the widgets require at runtime:
  - d3.js 7.9.0 (Mike Bostock, ISC): core rendering, 279,706 bytes minified
  - d3-hexbin 0.2.2, d3-sankey 0.12.3 (Mike Bostock, BSD-3-Clause): chart layouts
  - jsPDF 2.5.2 (James Hall, yWorks GmbH; MIT): PDF export

These libraries are essential and cannot be reduced without removing
functionality. Their copyright holders are listed in Authors@R with role 'cph';
full attribution is in inst/COPYRIGHTS.

An optional in-browser DuckDB-WASM engine (~22Mb) is **not** bundled; users opt
in via install_duckdb_wasm(), which downloads and sha256-verifies the binary
into tools::R_user_dir("myIO", "cache"). All dependencies it introduces are in
Suggests and guarded by requireNamespace().
