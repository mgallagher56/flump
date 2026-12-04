# @flump/icons

The stamp glyphs (W6, G16 in `docs/design/app-redesign/PRODUCTION-PLAN.md`): the approved take B set, 83 glyphs on a 24-unit grid.

- `svg/<kebab lucide name>.svg` is the only source of each glyph's artwork. It previews as the line form. The root carries `data-lucide` (the lucide component it replaces) and `data-aliases` (lucide's other names for it); each `<path>` is one part with `data-role` (body, stem, detail, hole or slash) and, for a stem or a detail, `data-w`, its solid-form weight. `src/forms.ts` says how each role draws.
- `bun scripts/generate-icons.ts` writes `src/web.generated.ts` (one React component per glyph, named and propped as the lucide glyph it replaces, plus the alias names) and `src/native.generated.ts` (path data per glyph for react-native-svg). Never edit them by hand: `bun run check:laws` runs the generator with `--check` and fails when either is out of step with the SVGs.

## Forms

The web components draw the solid form by default: bodies filled, details and holes cut out through an SVG mask with a `useId` id, ink in `currentColor` only, no gradient or filter (the paper seal supplies the material). Pass `form="line"` for the line form (every part stroked at 2 units, or at `strokeWidth`), which filled primary buttons and forced colours use. The solid form ignores `strokeWidth` and `absoluteStrokeWidth`.

Import glyphs one by one (`import { House } from "@flump/icons/web"`): each is a pure module-level constant, so a bundler drops the rest. `webGlyphs` holds them all, for the stamp sheet and the tests only.
