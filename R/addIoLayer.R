#' Add a Layer to a myIO Chart
#'
#' Adds individual layer to a myIO widget
#'
#' @param myIO an htmlwidget object created by the \code{myIO()} function
#' @param type chart type
#' @param color optional CSS color string or vector for grouped layers. For
#'   \code{type = "regression"} the first element colors the raw scatter and the
#'   optional second element colors the fitted line and confidence band; supply
#'   the same color twice to render data and model in a single hue.
#' @param label unique layer label
#' @param data data frame backing the layer
#' @param mapping named aesthetic mapping list. Field requires x_var, y_var,
#'   time (numeric seconds), and entity; team, label, and kind are optional.
#' @param transform transform name applied before serialization
#' @param options layer options passed through to the widget config. For field,
#'   pitchLength and pitchWidth default to 105 and 68 meters; maxGap defaults to
#'   0.5 seconds. events is a list of records, or a data.frame with one row per event,
#'   with time, type, and player fields.
#'   Field analysis overlays are off by default: overlays = list(shape = TRUE,
#'   separation = TRUE) enables the team width x depth box and the selected
#'   player's nearest-opponent line with a metrics panel. minPlayers (whole
#'   number >= 2, default 2) is the fewest positioned players for a team width
#'   or depth; below it the metric is missing, never 0. excludeEntities is a
#'   vector of entity ids (e.g. goalkeepers) left out of shape metrics only.
#'   metricWindow = c(t0, t1) sets the interval, in seconds, for the
#'   mean/min/max summaries; the default is the whole clip.
#'
#' @return A modified \code{myIO} htmlwidget object with the new layer appended
#'   to the configuration.
#' @examples
#' myIO(data = mtcars) |>
#'   addIoLayer(
#'     type = "point", label = "points",
#'     mapping = list(x_var = "wt", y_var = "mpg")
#'   )
#'
#' @export
addIoLayer <- function(myIO,
                       type,
                       color = NULL,
                       label,
                       data = NULL,
                       mapping,
                       transform = "identity",
                       options = list(barSize = "large",
                                      toolTipOptions = list(suppressY = FALSE))) {
  assert_myIO(myIO)

  if (isTRUE(myIO$x$config$sparkline)) {
    sparkline_types <- c("line", "bar", "area")
    if (!type %in% sparkline_types) {
      stop(sprintf(
        "Sparkline mode only supports types: %s. Got: '%s'",
        paste(sparkline_types, collapse = ", "), type
      ), call. = FALSE)
    }
  }

  existing_layers <- myIO$x$config$layers
  # Every colour this call defaults comes from the palette; mark those layers so
  # a theme with its own palette (the engine's applyThemePalette) can recolour
  # them without touching colours the user passed.
  auto_color <- is.null(color)

  if (is.null(data)) {
    data <- myIO$x$data
  }
  data <- ensure_source_key(data)

  if (inherits(data, "grouped_df")) {
    return(mark_auto_color(expand_grouped_df(myIO, type, color, label, data, mapping, transform, options),
                           length(existing_layers), auto_color))
  }

  validate_layer_inputs(type, transform, mapping, label, data, existing_layers)

  presets <- list(barSize = "large", toolTipOptions = list(suppressY = FALSE))
  if (is.null(options)) {
    options <- presets
  }

  if (type == "field") {
    options <- validate_field_options(options)
  }

  check_layer_compatibility(type, existing_layers)

  if (type == "waterfall" && transform == "identity") {
    transform <- "cumulative"
  }
  if (type == "quantile_dots" && transform == "identity") {
    transform <- "quantile_dots"
  }

  # Standalone types whose renderer draws every group inside one layer. Splitting
  # them into one layer per group breaks the standalone rule and renders nothing.
  groups_in_renderer <- type %in% c("radar", "parallel")

  if (is.null(color) && (!("group" %in% names(mapping)) || groups_in_renderer) && type != "gauge") {
    color <- if (type %in% c("donut", "treemap", "sankey", "waffle", "funnel", "radar", "parallel")) {
      OKABE_ITO_PALETTE
    } else {
      # Each separately added layer takes the next palette colour, so layers
      # are distinct and adding one never recolours those before it.
      OKABE_ITO_PALETTE[[(length(existing_layers) %% length(OKABE_ITO_PALETTE)) + 1]]
    }
  }

  transform_mapping <- mapping

  # Auto-inject mapping for transforms that produce output columns (Decision #11)
  mapping <- inject_transform_mapping(transform, mapping)
  if (transform == "quantile_dots") {
    mapping$y_var <- "value"
  }

  layer_id <- next_layer_id(existing_layers)

  if (is_composite(type)) {
    sub_layers <- expandComposite(type, data, mapping, label, color, options)
    tick_labels <- derive_positional_x_tick_labels(type, sub_layers)
    if (!is.null(tick_labels)) {
      myIO$x$config$axes$xTickLabels <- tick_labels
    }
    y_tick_labels <- derive_positional_y_tick_labels(type, sub_layers)
    if (!is.null(y_tick_labels)) {
      myIO$x$config$axes$yTickLabels <- y_tick_labels
      if (is.null(myIO$x$config$axes$yAxisLabel) && !is.null(mapping$group)) {
        myIO$x$config$axes$yAxisLabel <- mapping$group
      }
    }
    for (i in seq_along(sub_layers)) {
      sl <- sub_layers[[i]]
      sl_mapping <- inject_transform_mapping(sl$transform, sl$mapping)
      transform_fn <- get_transform(sl$transform)
      transformed <- transform_fn(sl$data, sl_mapping, options)
      layer_options <- if (!is.null(sl$options)) modifyList(options, sl$options) else options
      myIO$x$config$layers <- c(
        myIO$x$config$layers,
        list(build_layer(
          layer_type = sl$type, layer_label = sl$label,
          layer_data = as_layer_rows(transformed$data),
          layer_mapping = sl_mapping, layer_color = sl$color,
          layer_transform_meta = transformed$meta,
          options = layer_options, transform = sl$transform,
          layer_id = layer_id, order = i,
          composite = type, composite_role = sl$role,
          scale_hints = sl$scaleHints
        ))
      )
    }
    return(mark_auto_color(myIO, length(existing_layers), auto_color))
  }

  transform_fn <- get_transform(transform)
  if (!(transform %in% VALID_COMBINATIONS[[type]])) {
    stop("addIoLayer(): Transform '", transform, "' is not valid for layer type '", type, "'.", call. = FALSE)
  }

  # A point cloud ships its points packed in options, not as JSON rows.
  if (type == "pointcloud") {
    options <- c(options, pointcloud_payload(data, mapping))
    myIO$x$config$layers <- c(
      myIO$x$config$layers,
      list(build_layer(
        layer_type = type, layer_label = label, layer_data = list(),
        layer_mapping = mapping, layer_color = color, layer_transform_meta = list(),
        options = options, transform = transform, layer_id = layer_id, order = 1L
      ))
    )
    return(mark_auto_color(myIO, length(existing_layers), auto_color))
  }

  if (length(grep("group", names(mapping))) == 0 || groups_in_renderer) {
    transformed <- transform_fn(data, transform_mapping, options)
    transformed_data <- transformed$data

    if (type == "treemap") {
      layer_data <- build_tree(transformed_data, label, mapping$level_1, mapping$level_2)
    } else {
      layer_data <- as_layer_rows(transformed_data)
    }

    myIO$x$config$layers <- c(
      myIO$x$config$layers,
      list(build_layer(
        layer_type = type,
        layer_label = label,
        layer_data = layer_data,
        layer_mapping = mapping,
        layer_color = color,
        layer_transform_meta = transformed$meta,
        options = options,
        transform = transform,
        layer_id = layer_id,
        order = 1L
      ))
    )
    return(mark_auto_color(myIO, length(existing_layers), auto_color))
  }

  myIO$x$config$layers <- c(
    myIO$x$config$layers,
    build_grouped_layers(data, mapping, type, label, color, transform_fn, options, layer_id, transform, existing_layers)
  )

  mark_auto_color(myIO, length(existing_layers), auto_color)
}

mark_auto_color <- function(myIO, n_before, auto_color) {
  layers <- myIO$x$config$layers
  if (auto_color && length(layers) > n_before) {
    for (i in seq(n_before + 1L, length(layers))) {
      if (!is.null(layers[[i]]$color)) layers[[i]]$colorAuto <- TRUE
    }
    myIO$x$config$layers <- layers
  }
  myIO
}

build_layer <- function(layer_type, layer_label, layer_data, layer_mapping, layer_color,
                        layer_transform_meta, options, transform, layer_id, order,
                        derived_from = NULL, composite = NULL, composite_role = NULL,
                        scale_hints = NULL, group_var = NULL) {
  layer <- list(
    id = if (order == 1L) layer_id else sprintf("%s_sub_%02d", layer_id, order),
    type = layer_type,
    color = layer_color,
    label = layer_label,
    data = layer_data,
    mapping = layer_mapping,
    options = options,
    transform = transform,
    transformMeta = layer_transform_meta,
    encoding = list(),
    sourceKey = "_source_key",
    derivedFrom = derived_from,
    order = order,
    visibility = TRUE
  )
  if (!is.null(composite)) {
    layer$`_composite` <- composite
    layer$`_compositeRole` <- composite_role
  }
  if (!is.null(scale_hints)) {
    layer$scaleHints <- scale_hints
  }
  # Marks a layer whose label IS a value of `group_var`. Composite sub-layers
  # carry mapping$group too but their labels are not bare group values, so they
  # deliberately never get this field.
  if (!is.null(group_var)) {
    layer$groupVar <- group_var
  }
  layer
}

derive_positional_x_tick_labels <- function(type, sub_layers) {
  if (!(type %in% c("boxplot", "violin", "comparison"))) {
    return(NULL)
  }

  positions <- character()
  labels <- character()
  for (sl in sub_layers) {
    if (is.null(sl$data) || is.null(sl$mapping$x_var) || is.null(sl$mapping$group)) {
      next
    }
    x_col <- sl$mapping$x_var
    group_col <- sl$mapping$group
    if (!(x_col %in% names(sl$data)) || !(group_col %in% names(sl$data))) {
      next
    }
    x_values <- sl$data[[x_col]]
    group_values <- sl$data[[group_col]]
    numeric_x <- suppressWarnings(as.numeric(x_values))
    keep <- !is.na(numeric_x) & abs(numeric_x - round(numeric_x)) < 1e-9 & !is.na(group_values)
    if (!any(keep)) {
      next
    }
    positions <- c(positions, as.character(numeric_x[keep]))
    labels <- c(labels, as.character(group_values[keep]))
  }

  if (length(positions) == 0L) {
    return(NULL)
  }

  first_seen <- !duplicated(positions)
  positions <- positions[first_seen]
  labels <- labels[first_seen]
  numeric_positions <- suppressWarnings(as.numeric(positions))
  if (all(!is.na(numeric_positions))) {
    order_idx <- order(numeric_positions)
    positions <- positions[order_idx]
    labels <- labels[order_idx]
  }
  stats::setNames(as.list(labels), positions)
}

derive_positional_y_tick_labels <- function(type, sub_layers) {
  if (!identical(type, "ridgeline")) {
    return(NULL)
  }

  positions <- character()
  labels <- character()
  for (sl in sub_layers) {
    if (is.null(sl$data) || is.null(sl$mapping$low_y) || is.null(sl$mapping$group)) {
      next
    }
    y_col <- sl$mapping$low_y
    group_col <- sl$mapping$group
    if (!(y_col %in% names(sl$data)) || !(group_col %in% names(sl$data))) {
      next
    }
    y_values <- suppressWarnings(as.numeric(sl$data[[y_col]]))
    group_values <- sl$data[[group_col]]
    keep <- !is.na(y_values) & abs(y_values - round(y_values)) < 1e-9 & !is.na(group_values)
    if (!any(keep)) {
      next
    }
    positions <- c(positions, as.character(y_values[keep]))
    labels <- c(labels, as.character(group_values[keep]))
  }

  if (length(positions) == 0L) {
    return(NULL)
  }

  first_seen <- !duplicated(positions)
  positions <- positions[first_seen]
  labels <- labels[first_seen]
  numeric_positions <- suppressWarnings(as.numeric(positions))
  if (all(!is.na(numeric_positions))) {
    order_idx <- order(numeric_positions)
    positions <- positions[order_idx]
    labels <- labels[order_idx]
  }
  stats::setNames(as.list(labels), positions)
}

validate_layer_inputs <- function(type, transform, mapping, label, data, existing_layers) {
  if (!is.character(type) || length(type) != 1 || is.na(type) || !(type %in% ALLOWED_TYPES)) {
    msg <- paste0("addIoLayer(): Unknown layer type '", paste(type, collapse = ", "), "'. Must be one of: ",
                  paste(ALLOWED_TYPES, collapse = ", "), ".")
    if (is.character(type) && length(type) == 1 && !is.na(type) && nchar(type) > 0) {
      matches <- agrep(type, ALLOWED_TYPES, value = TRUE, max.distance = 0.2)
      if (length(matches) > 0) {
        msg <- paste0(msg, " Did you mean '", matches[1], "'?")
      }
    }
    stop(msg, call. = FALSE)
  }
  if (!is.character(transform) || length(transform) != 1 || is.na(transform)) {
    stop("addIoLayer(): `transform` must be a single character string.", call. = FALSE)
  }
  if (!is.list(mapping)) {
    stop("addIoLayer(): `mapping` must be a list, e.g. list(x_var = 'col1', y_var = 'col2').", call. = FALSE)
  }
  if (!is.character(label) || length(label) != 1 || is.na(label)) {
    stop("addIoLayer(): `label` must be a single character string.", call. = FALSE)
  }
  if (is.null(data)) {
    stop("addIoLayer(): `data` must be provided either in addIoLayer() or myIO().", call. = FALSE)
  }

  if (!("group" %in% names(mapping))) {
    existing_labels <- vapply(existing_layers, function(layer) layer$label, character(1))
    if (label %in% existing_labels) {
      stop("addIoLayer(): Layer label '", label, "' already exists. Each layer must have a unique label.", call. = FALSE)
    }
  }
  if (type == "quantile_dots" && "group" %in% names(mapping)) {
    stop("addIoLayer(): type 'quantile_dots' uses `x_var` as the distribution group; do not supply a separate `group` mapping.", call. = FALSE)
  }

  # Override required mapping for transforms that produce output columns
  transform_contract <- TRANSFORM_INPUT_CONTRACTS[[transform]]
  if (!is.null(transform_contract)) {
    required_map <- transform_contract$required_map
  } else {
    required_map <- switch(type,
      field = c("x_var", "y_var", "time", "entity"),
      treemap = c("level_1", "level_2"),
      gauge = c("value"),
      histogram = c("value"),
      heatmap = c("x_var", "y_var", "value"),
      raster = c("x_var", "y_var", "value"),
      pointcloud = c("x_var", "y_var", "z_var"),
      candlestick = c("x_var", "open", "high", "low", "close"),
      waterfall = c("x_var", "y_var"),
      sankey = c("source", "target", "value"),
      boxplot = c("x_var", "y_var"),
      violin = c("x_var", "y_var"),
      qq = c("y_var"),
      ridgeline = c("x_var", "y_var", "group"),
      rangeBar = c("x_var", "low_y", "high_y"),
      area = c("x_var", "low_y", "high_y"),
      hexbin = c("x_var", "y_var", "radius"),
      survfit = c("time", "status"),
      histogram_fit = c("value"),
      dumbbell = c("x_var", "low_y", "high_y"),
      waffle = c("category", "value"),
      bump = c("x_var", "y_var", "group"),
      radar = c("axis", "value"),
      funnel = c("stage", "value"),
      parallel = c("dimensions"),
      calendarHeatmap = c("date", "value"),
      c("x_var", "y_var")
    )
  }
  missing_map <- setdiff(required_map, names(mapping))
  if (length(missing_map) > 0) {
    stop("addIoLayer(): Missing required mapping for type '", type, "': ",
         paste(missing_map, collapse = ", "), ".", call. = FALSE)
  }

  if (type == "field") {
    if ("group" %in% names(mapping)) stop("field uses team, not group, mapping.", call. = FALSE)
    for (key in intersect(c("x_var", "y_var", "time", "entity", "team", "label", "kind"), names(mapping))) {
      col <- mapping[[key]]
      if (!is.character(col) || length(col) != 1L || is.na(col) || !(col %in% names(data)))
        stop("field mapping must name an existing column: ", key, call. = FALSE)
    }
    for (key in c("x_var", "y_var", "time")) {
      if (!is.numeric(data[[mapping[[key]]]])) stop("field coordinates and time must be numeric.", call. = FALSE)
    }
  }

  # Fields produced by the transform should be skipped in column-existence checks
  skip_fields <- if (!is.null(transform_contract)) transform_contract$skip_column_check else character(0)

  mapped_fields <- intersect(c("x_var", "y_var", "group", "level_1", "level_2", "value", "low_y", "high_y", "open", "high", "low", "close", "total", "source", "target", "date"), names(mapping))
  mapped_fields <- setdiff(mapped_fields, skip_fields)
  for (field in mapped_fields) {
    if (!mapping[[field]] %in% colnames(data)) {
      stop("addIoLayer(): Column '", mapping[[field]], "' not found in data. ",
           "Available columns: ", paste(colnames(data), collapse = ", "), ".",
           call. = FALSE)
    }
  }

  numeric_fields <- intersect(c("y_var", "value", "low_y", "high_y", "open", "high", "low", "close"), names(mapping))
  numeric_fields <- setdiff(numeric_fields, skip_fields)
  if (type %in% c("line", "point", "bar", "hexbin", "area", "groupedBar", "histogram", "gauge", "donut", "candlestick", "waterfall", "sankey", "violin", "quantile_dots", "fan")) {
    for (nf in numeric_fields) {
      if (!is.numeric(data[[mapping[[nf]]]])) {
        stop("addIoLayer(): Mapped field '", mapping[[nf]], "' must be numeric for type '", type, "'.", call. = FALSE)
      }
    }
  }

  if (type == "heatmap" && !is.numeric(data[[mapping[["value"]]]])) {
    stop("addIoLayer(): Mapped field '", mapping[["value"]], "' must be numeric for type '", type, "'.", call. = FALSE)
  }

  if (type %in% c("raster", "image", "pointcloud")) {
    keys <- switch(type,
      raster = c("x_var", "y_var", "value", "shade"),
      image = c("x_var", "y_var"),
      pointcloud = c("x_var", "y_var", "z_var", "red", "green", "blue", "class", "sigma")
    )
    for (key in intersect(keys, names(mapping))) {
      col <- mapping[[key]]
      if (!col %in% colnames(data)) {
        stop("addIoLayer(): Column '", col, "' not found in data. ",
             "Available columns: ", paste(colnames(data), collapse = ", "), ".",
             call. = FALSE)
      }
      if (!is.numeric(data[[col]])) {
        stop("addIoLayer(): Mapped field '", col, "' must be numeric for type '", type, "'.", call. = FALSE)
      }
    }
  }

  if (type == "calendarHeatmap") {
    if (nrow(data) == 0L) {
      stop("addIoLayer(): type 'calendarHeatmap' requires data with at least 1 row (got no rows).", call. = FALSE)
    }
    if (!is.numeric(data[[mapping[["value"]]]])) {
      stop("addIoLayer(): Mapped field '", mapping[["value"]],
           "' must be numeric for type 'calendarHeatmap'.", call. = FALSE)
    }
    date_col <- data[[mapping[["date"]]]]
    dates <- tryCatch(as.Date(date_col), error = function(e) NULL)
    if (is.null(dates) || any(is.na(dates))) {
      stop("addIoLayer(): Mapped field '", mapping[["date"]],
           "' must be Date or coercible via as.Date() for type 'calendarHeatmap'.",
           call. = FALSE)
    }
    years <- unique(as.integer(format(dates, "%Y")))
    if (length(years) > 1L) {
      stop("addIoLayer(): type 'calendarHeatmap' data spans multiple calendar years (",
           paste(range(years), collapse = "-"),
           "). v1.2 supports a single year per layer. Use setFacet() for multi-year layouts (planned for v1.3).",
           call. = FALSE)
    }
    data[[mapping[["date"]]]] <- format(dates, "%Y-%m-%d")
  }

  if (type == "waterfall" && !is.numeric(data[[mapping[["y_var"]]]])) {
    stop("addIoLayer(): Mapped field '", mapping[["y_var"]], "' must be numeric for type '", type, "'.", call. = FALSE)
  }

  if (type == "sankey" && !is.numeric(data[[mapping[["value"]]]])) {
    stop("addIoLayer(): Mapped field '", mapping[["value"]], "' must be numeric for type '", type, "'.", call. = FALSE)
  }

  if (type == "ridgeline" && !is.numeric(data[[mapping[["x_var"]]]])) {
    stop("addIoLayer(): Mapped field '", mapping[["x_var"]], "' must be numeric for type '", type, "'.", call. = FALSE)
  }

  invisible(NULL)
}

check_layer_compatibility <- function(type, existing_layers) {
  new_group <- COMPATIBILITY_GROUPS[[type]]
  current_groups <- unique(vapply(existing_layers, function(layer) COMPATIBILITY_GROUPS[[layer$type]], character(1)))
  if (length(current_groups) == 0) {
    return(invisible(NULL))
  }

  incompatible <- vapply(current_groups, function(group) !(new_group %in% GROUP_MATRIX[[group]]), logical(1))
  if (!any(incompatible)) {
    return(invisible(NULL))
  }

  conflict_group <- current_groups[[which(incompatible)[1]]]
  allowed_types <- names(Filter(function(group) group %in% GROUP_MATRIX[[conflict_group]], COMPATIBILITY_GROUPS))
  stop(
    "addIoLayer(): Cannot add layer type '", type, "' because it is incompatible with existing group '", conflict_group,
    "'. Compatible layer types here are: ", paste(sort(unique(allowed_types)), collapse = ", "), ".",
    call. = FALSE
  )
}

build_grouped_layers <- function(data, mapping, type, label, color, transform_fn, options, layer_id,
                                 transform = "identity", existing_layers = list()) {
  group_list <- unique(data[[mapping$group]])
  group_names <- group_labels(group_list)
  if (is.null(color)) {
    color <- rep_len(OKABE_ITO_PALETTE, length(group_list))
  } else {
    color <- rep_len(color, length(group_list))
  }

  layers <- list()
  existing_labels <- vapply(existing_layers, function(layer) layer$label, character(1))

  for (index in seq_along(group_list)) {
    group_value <- group_list[[index]]
    layer_label <- group_names[[index]]
    all_labels <- c(existing_labels, vapply(layers, function(layer) layer$label, character(1)))
    if (layer_label %in% all_labels) {
      # Fall back to the legacy "<label> - <group>" form when the bare group
      # value would collide with a layer already on the chart.
      layer_label <- paste0(label, " \u2014 ", group_names[[index]])
    }
    if (layer_label %in% all_labels) {
      stop("addIoLayer(): Layer label '", layer_label, "' already exists.", call. = FALSE)
    }

    temp_df <- data[group_matches(data[[mapping$group]], group_value), , drop = FALSE]
    transformed <- transform_fn(temp_df, mapping, options)
    layers[[length(layers) + 1L]] <- build_layer(
      layer_type = type,
      layer_label = layer_label,
      layer_data = as_layer_rows(transformed$data),
      layer_mapping = mapping,
      layer_color = color[[index]],
      layer_transform_meta = transformed$meta,
      options = options,
      transform = transform,
      layer_id = layer_id,
      order = index,
      derived_from = layer_id,
      group_var = mapping$group
    )
  }

  layers
}

# Transform input contracts: override validation for transforms that produce output columns
TRANSFORM_INPUT_CONTRACTS <- list(
  ci = list(
    required_map = c("x_var", "y_var"),
    skip_column_check = c("low_y", "high_y"),
    auto_mapping = list(low_y = "low_y", high_y = "high_y")
  ),
  mean_ci = list(
    required_map = c("x_var", "y_var"),
    skip_column_check = c("low_y", "high_y"),
    auto_mapping = list(low_y = "low_y", high_y = "high_y")
  ),
  pairwise_test = list(
    required_map = c("x_var", "y_var"),
    skip_column_check = c("x1", "x2", "y", "group1", "group2",
                           "p_value", "label", "method", "statistic"),
    auto_mapping = list(x1 = "x1", x2 = "x2", y = "y",
                         label = "label", p_value = "p_value")
  ),
  survfit = list(
    required_map = c("time", "status"),
    skip_column_check = c("x_var", "y_var", "low_y", "high_y"),
    auto_mapping = list(x_var = "time", y_var = "surv",
                        low_y = "ci_lower", high_y = "ci_upper")
  ),
  quantile_dots = list(
    required_map = c("x_var", "y_var"),
    skip_column_check = c("quantile_rank", "threshold_relationship"),
    auto_mapping = list(
      quantile_rank = "quantile_rank",
      threshold_relationship = "threshold_relationship"
    )
  )
)

inject_transform_mapping <- function(transform, mapping) {
  contract <- TRANSFORM_INPUT_CONTRACTS[[transform]]
  if (!is.null(contract) && !is.null(contract$auto_mapping)) {
    for (field in names(contract$auto_mapping)) {
      if (is.null(mapping[[field]])) {
        mapping[[field]] <- contract$auto_mapping[[field]]
      }
    }
  }
  mapping
}

# Field overlay options (#169). Returns options with JSON-stable shapes.
validate_field_options <- function(options, caller = "addIoLayer") {
  overlays <- options$overlays
  if (!is.null(overlays)) {
    keys <- names(overlays)
    if (!is.list(overlays) || length(overlays) == 0L || is.null(keys) || any(keys == "") ||
        !all(keys %in% c("shape", "separation")) ||
        !all(vapply(overlays, function(v) is.logical(v) && length(v) == 1L && !is.na(v), logical(1)))) {
      stop(caller, "(): field option overlays must be a named list of TRUE/FALSE values for shape and separation.", call. = FALSE)
    }
  }
  min_players <- options$minPlayers
  if (!is.null(min_players)) {
    if (!is.numeric(min_players) || length(min_players) != 1L || !is.finite(min_players) ||
        min_players < 2 || min_players != round(min_players)) {
      stop(caller, "(): field option minPlayers must be a whole number of at least 2.", call. = FALSE)
    }
    options$minPlayers <- as.integer(min_players)
  }
  exclude <- options$excludeEntities
  if (!is.null(exclude)) {
    if (is.list(exclude)) exclude <- unlist(exclude, use.names = FALSE)
    if (!(is.character(exclude) || is.numeric(exclude)) || anyNA(exclude)) {
      stop(caller, "(): field option excludeEntities must be a vector of entity ids.", call. = FALSE)
    }
    options$excludeEntities <- as.list(as.character(exclude))
  }
  window <- options$metricWindow
  if (!is.null(window)) {
    if (!is.numeric(window) || length(window) != 2L || !all(is.finite(window)) || window[1] > window[2]) {
      stop(caller, "(): field option metricWindow must be c(start, end) in seconds with start <= end.", call. = FALSE)
    }
    options$metricWindow <- as.numeric(window)
  }
  events <- options$events
  if (is.data.frame(events)) {
    # One record per row; NA cells are dropped so optional fields stay absent.
    options$events <- lapply(seq_len(nrow(events)), function(i) {
      row <- lapply(events[i, , drop = FALSE], function(v) if (is.factor(v)) as.character(v) else v)
      row[!vapply(row, function(v) length(v) == 1L && is.na(v), logical(1))]
    })
  }
  options
}
