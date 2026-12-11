# v1.6.0 audit: measurements (2026-12-03)

These measurements back `md/strategy/v1.6.0-roadmap.md`. Baseline: `main` at 85e9aa1, the 1.5.0
bundle as built (`inst/htmlwidgets/myIO/myIOapi.js`).

## Method

- `scripts/gen.R` builds one widget config per chart type and N with `pkgload::load_all()` on the
  repo, plus a `setTheme(mode = "dark")` copy at the smallest N. Data is synthetic (`set.seed(1)`),
  except the field chart, which uses the Metrica sample in `tests/playwright/fixtures/`.
- `scripts/harness.html` loads d3, d3-hexbin, d3-sankey, the built bundle and `style.css`, and
  mounts `new myIOchart()` into a 100%-wide, 400 px-tall div. A MutationObserver on the chart
  records each DOM change. "Settle" is the time until the last mutation, with 250 ms of quiet as
  the end condition.
- `scripts/drive.cjs` runs headless Chromium through `@playwright/test`. It has these phases:
  - `perf`: desktop 1280x800. First paint (two rAFs after construction), settle, node count, JS
    heap (CDP), hover frame p95 over 40 pointer moves, and resize settle with nodes added/removed.
  - `anim`: 1000x700 at the smallest N per type. Initial draw, `updateData()` with perturbed
    values, `updateOptions()` with empty options (should change nothing), `resize(600, 400)`,
    and inline-legend toggle. It also covers destroy-and-recreate (the Shiny `renderMyIO` path),
    rAF calls and live intervals for 1.2 s after `destroy()`, and the same runs under
    `reducedMotion: "reduce"`.
  - `mobile`: 390x844, touch, DPR 2. Tick-label overlap pairs, text outside the SVG, legend hit
    height and FAB size. A CDP touch press on a mark checks for a tooltip while pressed and
    400 ms after lift, and a 250 px synthetic touch swipe starting on the chart checks page scroll.
  - `polish`: 760x440 light and dark screenshots, plus the computed font family, size and fill
    of every SVG text.
  - `bundle`: bundle eval time and heap at 1x and 4x CPU throttle.
- `data/fab-overlap.json` counts data marks whose box intersects the FAB, at 760 and 390 px.
- Bundle composition comes from an esbuild metafile build with the repo's build flags:
  alasql 523 KB, src 307 KB, apache-arrow 225 KB, regl 126 KB, regl-scatterplot 95 KB,
  flatbuffers 9 KB (1,293 KB total minified, 337 KB gzip).

Re-run: from `scripts/`, run `Rscript gen.R`, start `node server.mjs`, then
`node drive.cjs out <phase>`. The configs (about 90 MB) are not committed.

Notes on the inputs. The 1e5 configs are 7-12 MB of inline JSON. Bar uses 100 and 1,000
categories. Lollipop and dumbbell are capped at 200 categories, and groupedBar at 300 categories
x 3 series. `point` forces `engine = "svg"`; `point_auto` uses the default `engine = "auto"`.
The beeswarm maps the numeric column to x and the group to a categorical y. Other mappings fail,
as OPT-7 in the roadmap describes. `data/perf-run1-table.txt` is an earlier pass whose raw JSON
was lost when the scratch area was cleaned; its numbers agree with `perf.json` within a few
percent.

Times are from an Apple-silicon Mac with unthrottled CPU, so a mid-range phone will be several
times slower. The bundle phase at 4x throttle showed `bar_100` going from 24 ms to 80 ms first paint.

## Performance (desktop)

| config | first paint ms | settle ms | nodes | heap MB | hover p95 ms | resize settle ms |
|---|---:|---:|---:|---:|---:|---:|
| area_1000 | 25 | 998 | 84 | 4.5 | 17.6 | 1107 |
| area_10000 | 45 | 990 | 87 | 14.6 | 17.8 | 1136 |
| area_100000 | 1226 | 831 | 81 | 95.7 | 24 | 1680 |
| bar_100 | 26 | 2982 | 444 | 4.3 | 19.3 | 3097 |
| bar_1000 | 78 | 20945 | 4044 | 5.1 | 17.5 | 21095 |
| beeswarm_1000 | 46 | 991 | 1075 | 6.7 | 17.7 | 1114 |
| beeswarm_10000 | 4026 | 867 | 10063 | 19.9 | 18.7 | 5629 |
| boxplot_1000 | 24 | 2999 | 74 | 3.3 | 17.5 | 1112 |
| boxplot_10000 | 25 | 2998 | 161 | 3.5 | 17.2 | 1114 |
| boxplot_100000 | 28 | 2992 | 771 | 5.1 | 17.7 | 1114 |
| bump_1000 | 24 | 999 | 159 | 3.7 | 17.4 | 1109 |
| calendarHeatmap_1000 | 26 | 983 | 401 | 4.6 | 18.2 | 1112 |
| candlestick_1000 | 56 | 963 | 3071 | 9.5 | 20.6 | 1109 |
| candlestick_10000 | 418 | 675 | 30083 | 66.3 | 59.5 | 1228 |
| candlestick_100000 | 4663 | <0 (no transition) | 300077 | 465.5 | 471.9 | n/a |
| comparison_1000 | 25 | 2999 | 95 | 3.7 | 17.6 | 1114 |
| donut_1000 | 28 | 982 | 43 | 3.5 | 18.2 | 1108 |
| dumbbell_100 | 27 | 998 | 642 | 4.5 | 17.7 | 1114 |
| dumbbell_1000 | 32 | 991 | 1242 | 5 | 18.3 | 1113 |
| field_1000 | 24 | <0 (no transition) | 198 | 3.9 | 17.7 | 102 |
| funnel_1000 | 26 | 982 | 37 | 2.9 | 18 | 1110 |
| gauge_1000 | 24 | 982 | 28 | 3.3 | 17.2 | 1112 |
| groupedBar_100 | 34 | 1022 | 666 | 5.9 | 17.6 | 1144 |
| groupedBar_1000 | 81 | 988 | 1866 | 7.9 | 17.5 | 1146 |
| heatmap_1000 | 36 | 984 | 1173 | 7 | 19.3 | 1115 |
| heatmap_10000 | 302 | 833 | 10626 | 16.8 | 21.2 | 1171 |
| heatmap_100000 | 10301 | <0 (no transition) | 101778 | 184.9 | 155 | 5580 |
| hexbin_1000 | 28 | 995 | 689 | 7.5 | 18.1 | 1115 |
| hexbin_10000 | 98 | 992 | 1499 | 11.1 | 17.7 | 1130 |
| hexbin_100000 | 4211 | 981 | 1711 | 27.7 | 17.6 | 3181 |
| histogram_1000 | 25 | 999 | 101 | 3.4 | 18.7 | 1115 |
| histogram_10000 | 31 | 982 | 86 | 4.1 | 17.8 | 1115 |
| histogram_100000 | 36 | 997 | 94 | 18.9 | 17.6 | 1113 |
| histogram_fit_1000 | 23 | 1699 | 205 | 3.8 | 17.6 | 1814 |
| histogram_fit_10000 | 22 | 1715 | 206 | 3.9 | 17.8 | 1830 |
| histogram_fit_100000 | 24 | 1349 | 191 | 3.6 | 18.4 | 1478 |
| image_1000 | 24 | <0 (no transition) | 90 | 3.1 | 17.6 | 1114 |
| line_1000 | 31 | 993 | 1096 | 4.3 | 18 | 1113 |
| line_10000 | 185 | 874 | 10093 | 20.9 | 24.9 | 1163 |
| line_100000 | 4609 | <0 (no transition) | 100093 | 148.4 | 225.3 | 3191 |
| lollipop_100 | 24 | 1000 | 545 | 3.4 | 17.7 | 1111 |
| lollipop_1000 | 27 | 997 | 1045 | 5.3 | 19.8 | 1117 |
| parallel_1000 | 28 | 979 | 1125 | 7.9 | 18.1 | 1115 |
| parallel_10000 | 126 | 875 | 10080 | 18.9 | 44.2 | 1147 |
| point_1000 | 38 | 979 | 1084 | 6.6 | 18.1 | 1108 |
| point_10000 | 285 | 750 | 10087 | 21.7 | 101.5 | 1210 |
| point_100000 | 6159 | <0 (no transition) | 100084 | 174.9 | 686.5 | n/a |
| point_auto_1000 | 38 | 978 | 1059 | 4.8 | 18.5 | 1109 |
| point_auto_10000 | 267 | 736 | 10074 | 22.4 | 87 | 1221 |
| point_auto_100000 | 6124 | <0 (no transition) | 100065 | 169.3 | 717.5 | n/a |
| pointcloud_1000 | 234 | <0 (no transition) | 42 | 7.9 | 17.6 | 116 |
| pointcloud_10000 | 271 | <0 (no transition) | 42 | 5.6 | 17.6 | 144 |
| pointcloud_100000 | 314 | <0 (no transition) | 42 | 8.6 | 17.5 | 140 |
| qq_1000 | 37 | 986 | 1066 | 5.9 | 18.8 | 1115 |
| qq_10000 | 299 | 822 | 10072 | 18.4 | 24 | 1205 |
| quantile_dots_1000 | 26 | 999 | 111 | 3.5 | 18.3 | 1114 |
| quantile_dots_10000 | 23 | 999 | 111 | 3.8 | 17.4 | 1115 |
| radar_1000 | 24 | 981 | 60 | 3.5 | 17.6 | 1115 |
| rangeBar_1000 | 21 | 999 | 41 | 3.1 | 17 | 1114 |
| raster_1000 | 78 | <0 (no transition) | 69 | 3.6 | 17.5 | 1113 |
| raster_10000 | 35 | <0 (no transition) | 78 | 4.8 | 17.9 | 1113 |
| raster_100000 | 1116 | <0 (no transition) | 69 | 19.7 | 17.5 | 1646 |
| regression_1000 | 48 | 963 | 1064 | 5.6 | 18.3 | 1110 |
| regression_10000 | 397 | 718 | 10073 | 24.6 | 82 | 1202 |
| ridgeline_1000 | 24 | 999 | 69 | 3.2 | 17.4 | 1115 |
| sankey_1000 | 27 | 983 | 42 | 3.1 | 18.3 | 1113 |
| survfit_1000 | 35 | 988 | 1069 | 6.4 | 19.2 | 1112 |
| survfit_10000 | 276 | 841 | 10080 | 22.6 | 19.5 | 1223 |
| treemap_1000 | 25 | 982 | 223 | 3.2 | 17.4 | 1117 |
| violin_1000 | 26 | 1999 | 59 | 3.4 | 17.3 | 1114 |
| violin_10000 | 25 | 1999 | 59 | 3.4 | 17.8 | 1112 |
| violin_100000 | 23 | 1997 | 59 | 3.4 | 17.5 | 1114 |
| waffle_1000 | 26 | 982 | 142 | 3 | 17.6 | 102 |
| waterfall_1000 | 25 | 999 | 73 | 3 | 17.8 | 1114 |

## Animations (settle ms; DOM nodes added/removed)

| type | initial | data update | no-op options | resize | legend off | reduced-motion update | rAF after destroy |
|---|---|---|---|---|---|---|---:|
| area | 1001 (+130/-32) | 991 (+35/-30) | 1006 (+32/-27) | 1104 (+27/-27) | - | 0 (+35/-30) | 0 |
| bar | 2965 (+664/-118) | 2975 (+130/-121) | 992 (+127/-122) | 3094 (+127/-122) | - | 0 (+130/-121) | 0 |
| beeswarm | 988 (+1109/-22) | 1003 (+28/-23) | 990 (+28/-23) | 1109 (+22/-23) | - | 0 (+28/-23) | 0 |
| boxplot | 2999 (+92/-15) | 1004 (+21/-16) | 1006 (+21/-16) | 1107 (+21/-16) | - | 0 (+21/-16) | 0 |
| bump | 999 (+207/-26) | 1001 (+72/-24) | 1000 (+69/-22) | 1103 (+69/-22) | 999 (+69/-23) | 0 (+72/-24) | 0 |
| calendarHeatmap | 982 (+410/-0) | 998 (+17/-16) | 0 (+17/-16) | 1108 (+17/-16) | - | 0 (+17/-16) | 0 |
| candlestick | 964 (+3105/-23) | 977 (+41/-26) | 986 (+32/-27) | 1120 (+27/-27) | - | 0 (+41/-26) | 0 |
| comparison | 2999 (+128/-24) | 1008 (+30/-24) | 1008 (+27/-22) | 1109 (+27/-22) | - | 0 (+30/-24) | 0 |
| donut | 982 (+71/-4) | 999 (+49/-6) | 1000 (+49/-6) | 1105 (+49/-6) | 1006 (+24/-6) | 0 (+49/-6) | 0 |
| dumbbell | 1001 (+858/-115) | 1003 (+127/-118) | 1006 (+124/-119) | 1107 (+124/-119) | - | 0 (+127/-118) | 0 |
| field | 0 (+295/-2) | 0 (+283/-4) | 0 (+283/-4) | 102 (+2/-1) | - | 0 (+283/-4) | 0 |
| funnel | 983 (+43/-4) | 1004 (+10/-9) | 0 (+10/-9) | 1116 (+10/-9) | - | 0 (+10/-9) | 0 |
| gauge | 983 (+26/-0) | 999 (+6/-5) | 1014 (+6/-5) | 1103 (+6/-5) | - | 0 (+6/-5) | 0 |
| groupedBar | 1024 (+910/-136) | 1042 (+176/-143) | 1000 (+173/-144) | 1156 (+173/-144) | 1022 (+165/-138) | 0 (+176/-143) | 0 |
| heatmap | 985 (+1355/-124) | 1004 (+130/-125) | 988 (+130/-125) | 1121 (+130/-125) | - | 0 (+130/-125) | 0 |
| hexbin | 999 (+653/-19) | 1002 (+31/-66) | 1008 (+28/-23) | 1120 (+28/-158) | - | 0 (+31/-66) | 0 |
| histogram | 997 (+147/-30) | 1000 (+58/-42) | 1000 (+40/-35) | 1106 (+40/-35) | - | 0 (+58/-42) | 0 |
| histogram_fit | 1688 (+241/-26) | 1704 (+32/-27) | 1009 (+32/-27) | 1800 (+32/-27) | - | 0 (+32/-27) | 0 |
| image | 0 (+133/-34) | 1006 (+49/-30) | 1001 (+34/-29) | 1117 (+28/-29) | - | 0 (+49/-30) | 0 |
| line | 986 (+1140/-26) | 986 (+63/-33) | 999 (+60/-34) | 1114 (+55/-34) | 1001 (+55/-345) | 0 (+63/-33) | 0 |
| lollipop | 982 (+765/-118) | 991 (+130/-121) | 999 (+127/-122) | 1108 (+127/-122) | - | 0 (+130/-121) | 0 |
| parallel | 980 (+1154/-0) | 999 (+53/-33) | 0 (+38/-23) | 1116 (+38/-23) | - | 0 (+53/-33) | 0 |
| point | 972 (+1128/-28) | 980 (+47/-24) | 992 (+47/-21) | 1108 (+47/-21) | 994 (+47/-331) | 0 (+47/-24) | 0 |
| point_auto | 974 (+1085/-19) | 995 (+37/-24) | 999 (+31/-26) | 1105 (+31/-26) | - | 0 (+37/-24) | 0 |
| pointcloud | 0 (+44/-0) | 0 (+10/-6) | 0 (+18/-11) | 116 (+10/-6) | - | 0 (+10/-6) | 0 |
| qq | 982 (+1096/-22) | 994 (+34/-25) | 1001 (+31/-26) | 1117 (+31/-26) | - | 0 (+34/-25) | 0 |
| quantile_dots | 1000 (+133/-18) | 993 (+24/-19) | 1005 (+24/-19) | 1109 (+24/-19) | - | 0 (+24/-19) | 0 |
| radar | 983 (+67/-0) | 1001 (+34/-15) | 1007 (+26/-11) | 1112 (+26/-11) | - | 0 (+34/-15) | 0 |
| rangeBar | 999 (+53/-12) | 997 (+30/-15) | 998 (+21/-16) | 1114 (+21/-16) | - | 0 (+30/-15) | 0 |
| raster | 0 (+108/-29) | 1003 (+31/-25) | 1000 (+28/-23) | 1104 (+28/-23) | - | 0 (+31/-25) | 0 |
| regression | 974 (+1090/-17) | 983 (+40/-23) | 992 (+34/-25) | 1122 (+34/-25) | - | 0 (+40/-23) | 0 |
| ridgeline | 998 (+97/-19) | 1000 (+28/-23) | 999 (+28/-23) | 1104 (+28/-23) | - | 0 (+28/-23) | 0 |
| sankey | 999 (+63/-14) | 1012 (+23/-20) | 0 (+23/-20) | 1117 (+23/-20) | - | 0 (+23/-20) | 0 |
| survfit | 985 (+1103/-25) | 989 (+37/-28) | 994 (+34/-29) | 1115 (+34/-29) | - | 0 (+37/-28) | 0 |
| treemap | 982 (+332/-1) | 1004 (+290/-45) | 1005 (+290/-45) | 1105 (+290/-45) | - | 0 (+290/-45) | 0 |
| violin | 1999 (+81/-18) | 1008 (+36/-23) | 1010 (+30/-25) | 1110 (+30/-25) | - | 0 (+36/-23) | 0 |
| waffle | 982 (+144/-0) | 1011 (+31/-2) | 1015 (+31/-2) | 1104 (+31/-2) | - | 0 (+31/-2) | 0 |
| waterfall | 999 (+105/-24) | 999 (+36/-27) | 1000 (+33/-28) | 1106 (+33/-28) | - | 0 (+36/-27) | 0 |

## Mobile (390x844, touch)

"none" under tooltip means no tooltip appeared at the mark the script pressed; for some types that mark is not interactive.

| type | tick-label overlaps | text outside SVG | legend hit px | tooltip while pressed | after lift | page scroll px on swipe |
|---|---:|---:|---:|---|---|---:|
| area | 0 | 0 | - | - | - | - |
| bar | 580 | 4 | - | - | - | - |
| beeswarm | 0 | 0 | - | shown | none | 0 |
| boxplot | 0 | 0 | - | none | none | 253 |
| bump | 0 | 0 | 20 | none | none | 252 |
| calendarHeatmap | 0 | 0 | - | shown | none | 253 |
| candlestick | 0 | 0 | - | shown | none | 251 |
| comparison | 0 | 0 | - | shown | none | 0 |
| donut | 0 | 0 | 20 | none | none | 252 |
| dumbbell | 580 | 4 | - | shown | none | 252 |
| field | 0 | 0 | - | none | none | 0 |
| funnel | 0 | 1 | - | shown | none | 0 |
| gauge | 0 | 0 | - | none | none | 253 |
| groupedBar | 580 | 4 | 20 | none | none | 252 |
| heatmap | 89 | 1 | - | none | none | 0 |
| hexbin | 0 | 0 | - | shown | none | 0 |
| histogram | 0 | 0 | - | shown | none | 0 |
| histogram_fit | 0 | 0 | - | none | none | 0 |
| image | 0 | 0 | - | - | - | - |
| line | 0 | 0 | 20 | off-screen | none | 0 |
| lollipop | 580 | 4 | - | shown | none | 0 |
| parallel | 0 | 0 | 20 | shown | none | 252 |
| point | 0 | 0 | 20 | off-screen | none | 0 |
| point_auto | 0 | 0 | - | shown | none | 0 |
| pointcloud | 0 | 0 | - | - | - | - |
| qq | 0 | 0 | - | shown | none | 250 |
| quantile_dots | 0 | 0 | - | none | none | 0 |
| radar | 0 | 1 | 20 | shown | none | 252 |
| rangeBar | 0 | 0 | - | off-screen | none | 0 |
| raster | 0 | 0 | - | - | - | - |
| regression | 0 | 0 | - | off-screen | none | 250 |
| ridgeline | 0 | 0 | - | off-screen | none | 0 |
| sankey | 0 | 0 | - | none | none | 253 |
| survfit | 0 | 0 | - | shown | none | 253 |
| treemap | 0 | 0 | 20 | none | none | 253 |
| violin | 0 | 0 | - | none | none | 252 |
| waffle | 0 | 0 | 20 | shown | none | 0 |
| waterfall | 0 | 0 | - | shown | none | 252 |

## Polish

From `data/polish.json`:
- Font family: 33 types use `--chart-font`. Funnel, gauge, radar, sankey and field use the
  page's `system-ui`, and parallel uses the browser default `sans-serif`.
- Font sizes in use: 10, 11, 12, 13, 16 and 20 px.
- Dark mode text in `rgb(0,0,0)`: funnel, gauge and parallel.

Screenshots: `screens/light_<type>.jpg`, `screens/dark_<type>.jpg`, `screens/mobile_<type>.jpg`,
and `screens/mobile_<type>_press.jpg` for the press cases cited in the roadmap.
