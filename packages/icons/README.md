# @flump/icons

The stamp glyphs (W6, G16 in `docs/design/app-redesign/PRODUCTION-PLAN.md`): the approved take B set and later additions, 86 glyphs on a 24-unit grid.

- `svg/<kebab lucide name>.svg` is the only source of each glyph's artwork. It previews as the line form. The root carries `data-lucide` (the lucide component it replaces) and `data-aliases` (lucide's other names for it); each `<path>` is one part with `data-role` (body, stem, detail, hole or slash) and, for a stem or a detail, `data-w`, its solid-form weight. `src/forms.ts` says how each role draws.
- `bun scripts/generate-icons.ts` writes `src/web.generated.ts` (one React component per glyph, named and propped as the lucide glyph it replaces, plus the alias names) and `src/native.generated.ts` (path data per glyph for react-native-svg). Never edit them by hand: `bun run check:laws` runs the generator with `--check` and fails when either is out of step with the SVGs.

## Forms

The web components draw the solid form: bodies filled, details and holes cut out through an SVG mask with a `useId` id, ink in `currentColor` only, no gradient or filter (the paper seal supplies the material). With no `form` prop a glyph renders both forms, the line form hidden by its own `display="none"` attribute (`data-form="auto"`), so the solid form shows wherever no stylesheet says otherwise; the web app's look (`@repo/ui` `app-look.css`) shows the line form instead inside filled primary buttons (A2) and under forced colours (R9). `form="solid"` or `form="line"` draws that form alone. The line form strokes every part at 2 units, or at `strokeWidth`; the solid form ignores `strokeWidth` and `absoluteStrokeWidth`.

`IconComponent` is the type a stamp or an icon slot takes: a glyph from here or a lucide-react direction glyph. apps/web and packages/ui import only the direction glyphs (chevrons, arrows, close, tick, external link, minus) from lucide-react; `scripts/check-lucide-imports.ts` in `check:laws` holds them to that (G16).

Import glyphs one by one (`import { House } from "@flump/icons/web"`): each is a pure module-level constant, so a bundler drops the rest. `webGlyphs` holds them all, for the stamp sheet and the tests only.
