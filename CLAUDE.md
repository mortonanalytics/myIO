# myIO — Interactive D3.js Visualization Library for R

`AGENTS.md` is a symlink to this file; keep one copy of the guidance
here.

## Portfolio context

- OSS engineering infrastructure that de-risks Morton Analytics’
  products. Not a standalone product or GTM tool.
- Target: R data scientists who need interactive web visualizations.
- Demo gallery and package docs: morton-analytics.com/myio/
  (reverse-proxied from the droplet).
- Brand context:
  `../morton-command-center/market-research/brand-strategy.md`.

## This repo owns the engine

The d3 engine source is `inst/htmlwidgets/myIO/src/`. `npm run build`
(esbuild) bundles it into `inst/htmlwidgets/myIO/myIOapi.js`; never
hand-edit the bundle, and commit the rebuilt bundle with the source
change (CI fails if they differ). `style.css` sits beside it.

pymyIO (`../pymyIO`, `mortonanalytics/pymyIO`) vendors this repo as a
submodule at `vendor/myIO/` and symlinks `myIOapi.js` and `style.css`,
so every JS/CSS change here changes both packages’ runtime.

1.  **Breaking JS changes need a paired pymyIO update.** Renaming,
    removing, or changing the contract of a config key, layer option,
    event name, or traitlet in the engine means updating pymyIO’s Python
    builder in lockstep: ship here, then immediately open a pymyIO PR
    that bumps the submodule; or stage both before either lands.
2.  **Additive changes** (new chart types, optional kwargs, event
    channels): note them in the commit message so pymyIO surfaces them
    on the next bump.
3.  **CRAN comes first.** `main` is the CRAN submission target. Before
    deleting engine code for a CRAN NOTE, grep `../pymyIO/src/` for
    uses.
4.  **Strict semver covers the engine** (`docs/versioning-policy.md`;
    2-year deprecation sunset tracked in
    `inst/deprecation-schedule.csv`). A breaking JS change is a major
    bump for both R and Python consumers.

Before any engine change, answer in one sentence: “Is this change
visible to a Python consumer?” If yes, say so in the PR description.
Open pymyIO bumps:
`gh issue list --repo mortonanalytics/pymyIO --label engine-bump-pending`.

## Cross-repo sync

- `.github/workflows/engine-bump-notify.yaml` opens a tracking issue in
  pymyIO on every push to `main` touching `inst/htmlwidgets/myIO/**`
  (needs secret `PYMYIO_SYNC_TOKEN`; no-ops without it). Put
  `[engine-breaking]` or `[engine-additive]` in the commit subject to
  classify it; default is additive.
- pymyIO’s `engine-bump-close.yaml` closes those issues once its
  submodule includes the SHA.

## Commands

- JS: `npm ci`, `npm run build`, `npm test` (vitest),
  `npm run test:playwright`.
- R: `R CMD check --as-cran` (0 errors, 0 warnings). CRAN flow:
  `/cran-check` → `/cran-review` → `/cran-submit`.

## Automation

- Backlog: one issue per run, `backlog-ready` from Ryan or from
  `idea-scout`’s four-bar check, `main` not red, no open
  `automation-pr`, isolated worktree. Stop before version bump, release,
  publication, or CRAN.
- `main` has no branch protection, so `gh pr merge --auto` merges at
  once, before CI. Never arm it here.
- Hold labels (`deferred`, `needs-human-auth`, `blocked-on-infra`) are
  Ryan’s to apply.
- Change only what the issue names, by a measured step; never swing to
  the opposite extreme. Chart defaults and visual output Ryan approved
  stay as they are; fix defects at their cause.
- Commit by explicit paths, never `git add -A`. Run local gates first
  and push once.
