suppressMessages(pkgload::load_all("../../../..", quiet = TRUE, export_all = FALSE))
set.seed(1)
out <- "configs"; dir.create(out, showWarnings = FALSE)
ft <- jsonlite::fromJSON("../../../../tests/playwright/fixtures/field-tracking-data.json")
png1 <- paste0("data:image/png;base64,", base64enc::base64encode(png::writePNG(array(runif(64*64*3), c(64,64,3)))))
cats <- function(k) paste0("C", sprintf("%02d", seq_len(k)))
xy <- function(n) data.frame(x = seq_len(n), y = cumsum(rnorm(n)), g = sample(c("a","b","c"), n, TRUE))
B <- list(
 line = function(n) myIO() |> addIoLayer(type="line", label="series", color=c("#0072B2","#E69F00","#009E73"), data=xy(n), mapping=list(x_var="x", y_var="y", group="g")),
 point = function(n) myIO(engine="svg") |> addIoLayer(type="point", label="pts", color=c("#0072B2","#E69F00","#009E73"), data=transform(xy(n), x=rnorm(n)), mapping=list(x_var="x", y_var="y", group="g")),
 point_auto = function(n) myIO() |> addIoLayer(type="point", label="pts", color="#0072B2", data=transform(xy(n), x=rnorm(n)), mapping=list(x_var="x", y_var="y")),
 area = function(n) { d <- xy(n); d$lo <- d$y-1; d$hi <- d$y+1; myIO() |> addIoLayer(type="area", label="band", color="#56B4E9", data=d, mapping=list(x_var="x", low_y="lo", high_y="hi")) },
 bar = function(n) { k <- min(n, 1e3); myIO() |> addIoLayer(type="bar", label="bars", color="#56B4E9", data=data.frame(c=cats(k), v=runif(k,1,10)), mapping=list(x_var="c", y_var="v")) |> defineCategoricalAxis(xAxis=TRUE) },
 groupedBar = function(n) { k <- min(n, 300); d <- expand.grid(c=cats(k), s=c("a","b","c"), stringsAsFactors=FALSE); d$v <- runif(nrow(d),1,10); myIO() |> addIoLayer(type="groupedBar", label="gb", color=c("#0072B2","#E69F00","#009E73"), data=d, mapping=list(x_var="c", y_var="v", group="s")) |> defineCategoricalAxis(xAxis=TRUE) },
 histogram = function(n) myIO() |> addIoLayer(type="histogram", label="hist", color="#CC79A7", data=data.frame(v=rnorm(n)), mapping=list(value="v")),
 hexbin = function(n) myIO() |> addIoLayer(type="hexbin", label="hex", color="#0072B2", data=data.frame(x=rnorm(n), y=rnorm(n)), mapping=list(x_var="x", y_var="y", radius=15)),
 treemap = function(n) myIO() |> addIoLayer(type="treemap", label="cars", data=mtcars, mapping=list(level_1="vs", level_2="cyl")),
 donut = function(n) myIO() |> addIoLayer(type="donut", label="donut", color=c("#E69F00","#56B4E9","#009E73"), data=aggregate(mpg ~ cyl, data=mtcars, FUN=mean), mapping=list(x_var="cyl", y_var="mpg")),
 gauge = function(n) myIO() |> addIoLayer(type="gauge", label="gauge", color="steelblue", data=data.frame(value=0.75), mapping=list(value="value")),
 heatmap = function(n) { k <- max(4, floor(sqrt(n))); d <- expand.grid(a=cats(k), b=cats(k), stringsAsFactors=FALSE); d$v <- runif(nrow(d)); myIO() |> addIoLayer(type="heatmap", label="hm", color="#4E79A7", data=d, mapping=list(x_var="a", y_var="b", value="v")) |> defineCategoricalAxis(xAxis=TRUE, yAxis=TRUE) },
 raster = function(n) { k <- floor(sqrt(n)); g <- expand.grid(x=seq_len(k), y=seq_len(k)); g$h <- sin(g$x/5)*cos(g$y/5); myIO() |> addIoLayer(type="raster", label="Height", data=g, mapping=list(x_var="x", y_var="y", value="h")) },
 image = function(n) myIO() |> addIoLayer(type="image", label="img", data=data.frame(x=c(0,20), y=c(0,15)), mapping=list(x_var="x", y_var="y"), options=list(src=png1)) |> setEqualAspect(),
 pointcloud = function(n) { d <- data.frame(x=rnorm(n), y=rnorm(n), z=rnorm(n)); myIO(height="400px") |> addIoLayer(type="pointcloud", label="Cloud", data=d, mapping=list(x_var="x", y_var="y", z_var="z")) },
 calendarHeatmap = function(n) myIO() |> addIoLayer(type="calendarHeatmap", label="commits", color="#4E79A7", data=data.frame(day=as.Date("2026-01-01")+0:364, v=rpois(365,3)), mapping=list(date="day", value="v")),
 candlestick = function(n) { o <- 100+cumsum(rnorm(n)); cl <- o+rnorm(n); myIO() |> addIoLayer(type="candlestick", label="Price", data=data.frame(d=seq_len(n), o=o, h=pmax(o,cl)+runif(n), l=pmin(o,cl)-runif(n), c=cl), mapping=list(x_var="d", open="o", high="h", low="l", close="c")) },
 waterfall = function(n) myIO() |> addIoLayer(type="waterfall", label="P&L", data=data.frame(step=c("Revenue","COGS","Gross Profit","OpEx","Tax","Net Income"), value=c(500,-200,NA,-120,-30,NA), t=c(FALSE,FALSE,TRUE,FALSE,FALSE,TRUE)), mapping=list(x_var="step", y_var="value", total="t")) |> defineCategoricalAxis(xAxis=TRUE),
 sankey = function(n) myIO() |> addIoLayer(type="sankey", label="Flow", color=c("#4E79A7","#F28E2B","#E15759","#76B7B2","#59A14F"), data=data.frame(source=c("Organic","Organic","Paid","Paid","Referral"), target=c("Landing","Blog","Landing","Promo","Landing"), value=c(300,120,200,80,150)), mapping=list(source="source", target="target", value="value")),
 rangeBar = function(n) myIO() |> addIoLayer(type="rangeBar", label="mean CI", transform="mean_ci", color="#4E79A7", data=iris, mapping=list(x_var="Species", y_var="Sepal.Length")),
 lollipop = function(n) { k <- min(n, 200); myIO() |> addIoLayer(type="lollipop", label="lp", color="#0072B2", data=data.frame(c=cats(k), v=runif(k,1,10)), mapping=list(x_var="c", y_var="v")) |> defineCategoricalAxis(xAxis=TRUE) },
 dumbbell = function(n) { k <- min(n, 200); myIO() |> addIoLayer(type="dumbbell", label="db", color="#0072B2", data=data.frame(c=cats(k), a=runif(k,1,5), b=runif(k,5,10)), mapping=list(x_var="c", low_y="a", high_y="b")) |> defineCategoricalAxis(xAxis=TRUE) },
 waffle = function(n) myIO() |> addIoLayer(type="waffle", label="wf", data=data.frame(cat=c("A","B","C","D"), v=c(40,30,20,10)), mapping=list(category="cat", value="v")),
 beeswarm = function(n) myIO() |> addIoLayer(type="beeswarm", label="bs", color="#0072B2", data=data.frame(g=sample(c("a","b","c"), n, TRUE), v=rnorm(n)), mapping=list(x_var="v", y_var="g")) |> defineCategoricalAxis(xAxis=FALSE, yAxis=TRUE),
 quantile_dots = function(n) myIO() |> addIoLayer(type="quantile_dots", label="qd", color="#0072B2", data=data.frame(g=sample(c("a","b","c"), n, TRUE), v=rnorm(n)), mapping=list(x_var="g", y_var="v"), options=list(source="empirical")),
 bump = function(n) { d <- expand.grid(x=1:8, g=paste0("T", 1:6), stringsAsFactors=FALSE); d$r <- ave(runif(nrow(d)), d$x, FUN=rank); myIO() |> addIoLayer(type="bump", label="rank", data=d, mapping=list(x_var="x", y_var="r", group="g")) },
 radar = function(n) myIO() |> addIoLayer(type="radar", label="r", data=data.frame(ax=rep(c("Speed","Power","Range","Cost","Comfort"),2), v=runif(10,2,9), g=rep(c("A","B"), each=5)), mapping=list(axis="ax", value="v", group="g")),
 funnel = function(n) myIO() |> addIoLayer(type="funnel", label="f", data=data.frame(s=c("Visit","Signup","Trial","Paid"), v=c(1000,400,150,60)), mapping=list(stage="s", value="v")),
 parallel = function(n) { d <- data.frame(a=rnorm(n), b=rnorm(n), c=rnorm(n), d=rnorm(n), g=sample(c("x","y"), n, TRUE)); myIO() |> addIoLayer(type="parallel", label="pc", data=d, mapping=list(dimensions=c("a","b","c","d"), group="g")) },
 boxplot = function(n) myIO() |> addIoLayer(type="boxplot", label="box", color="#4E79A7", data=data.frame(g=sample(c("a","b","c"), n, TRUE), v=rnorm(n)), mapping=list(x_var="g", y_var="v")),
 violin = function(n) myIO() |> addIoLayer(type="violin", label="vio", color="#59A14F", data=data.frame(g=sample(c("a","b","c"), n, TRUE), v=rnorm(n)), mapping=list(x_var="g", y_var="v"), options=list(showBox=TRUE, showMedian=TRUE)),
 ridgeline = function(n) myIO() |> addIoLayer(type="ridgeline", label="rl", color=c("#4E79A7","#F28E2B","#E15759"), data=transform(mtcars, cyl=as.character(cyl)), mapping=list(x_var="hp", y_var="mpg", group="cyl"), options=list(overlap=0.5)),
 qq = function(n) myIO() |> addIoLayer(type="qq", label="qq", color="#0072B2", data=data.frame(v=rnorm(n)), mapping=list(y_var="v"), options=list(envelope=TRUE)),
 comparison = function(n) myIO() |> addIoLayer(type="comparison", label="cmp", color="#4E79A7", data=iris, mapping=list(x_var="Species", y_var="Sepal.Width"), options=list(method="t.test", p_adjust="bonferroni")),
 regression = function(n) myIO() |> addIoLayer(type="regression", label="reg", color=c("#0072B2","#D55E00"), data=transform(xy(n), x=rnorm(n), y=rnorm(n)), mapping=list(x_var="x", y_var="y")),
 histogram_fit = function(n) myIO() |> addIoLayer(type="histogram_fit", label="hf", color="#CC79A7", data=data.frame(v=rnorm(n)), mapping=list(value="v")),
 survfit = function(n) myIO() |> addIoLayer(type="survfit", label="km", color="#0072B2", data=data.frame(t=rexp(n), s=rbinom(n,1,0.7)), mapping=list(time="t", status="s")),
 field = function(n) myIO(ft$tracking) |> addIoLayer("field", label="Match", mapping=list(x_var="x", y_var="y", time="time", entity="entity_id", team="team", label="label", kind="kind"), options=list(pitchLength=105, pitchWidth=68, events=ft$events))
)
scal <- c("line","point","point_auto","area","histogram","hexbin","raster","candlestick","boxplot","violin","heatmap","histogram_fit","pointcloud")
errs <- c()
for (nm in names(B)) {
  ns <- if (nm %in% scal) c(1e3, 1e4, 1e5) else 1e3
  if (nm %in% c("bar","groupedBar","lollipop","dumbbell")) ns <- c(1e2, 1e3)
  if (nm %in% c("beeswarm","quantile_dots","survfit","qq","regression","parallel")) ns <- c(1e3, 1e4)
  for (n in ns) {
    key <- paste0(nm, "_", format(n, scientific=FALSE))
    tryCatch({
      w <- B[[nm]](n)
      writeLines(htmlwidgets:::toJSON(w$x), file.path(out, paste0(key, ".json")))
      if (n == min(ns)) writeLines(htmlwidgets:::toJSON((w |> setTheme(mode = "dark"))$x), file.path(out, paste0(key, "__dark.json")))
    }, error = function(e) errs <<- c(errs, paste(key, conditionMessage(e))))
  }
}
cat(paste(errs, collapse="\n"), "\n")
