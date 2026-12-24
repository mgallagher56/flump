# E15 design tokens: architecture note

Scope: `packages/tokens/src/` (`@flump/tokens`, moved from `packages/ui/src/tokens/` by E12 T1.15; `@repo/ui` re-exports it) and `packages/ui/panda.preset.ts`. Direction: the Midnight and Mint palette (owner, 24 Nov 2026; section "Midnight and Mint palette" below), which replaced round 5's Direction C "Warm guide" palette (teal, sand, warm charcoal), on A's structure, with B's compact density available for simulators, tables and account lists. System theme is the default; `data-theme="light|dark"` overrides.

## Layers

1. **Primitives** (`colors`, `fontSizes`, `spacing`, `radii`, `shadows`, `sizes`, `durations`, ...): raw scales. Never referenced from components.
2. **Semantic tokens** (`semanticTokens`): the contract components use. Six colour namespaces stay fixed: `surface`, `text`, `border`, `primary`, `status`, `chart`. Plus semantic `shadows` (elevation), `spacing.density.*` and `sizes.density.*`.
3. **textStyles / keyframes**: composed from the tokens above (`textStyle: "heading.lg"`).
4. **Components**: consume semantic tokens and textStyles only (no raw hex, no primitives).

Files: `index.ts` (colours, radii, spacing, fontSizes, re-exports), `typography.ts`, `motion.ts`, `elevation.ts`, `layout.ts`. Name collision note: the Panda keyframes object is exported as `motionKeyframes` because `@repo/ui` already re-exports Panda's `keyframes()` helper.

## Prop vocabulary

Components use one vocabulary: `variant` (visual treatment, e.g. `solid | subtle | outline`), `tone` (meaning, e.g. `neutral | positive | warning | danger | info`) and `size` (`sm | md | lg`). Do not add `kind`, `type` (for visuals), `color` or `intent` props.

## Plain-values rule (for E12)

Raw token objects (`fontFamilies`, `textStyles`, `durations`, `easings`, `zIndex`, `sizes`, `motionKeyframes`) hold plain strings and numbers only: no token references, no Panda-only syntax, so another runtime can read them as data. The exceptions are `semanticTokens`, which by definition use `{ base, _dark }` / `{ base, _compact }` and `{token.path}` references. Durations and easings are plain strings; reduced motion is the consumer's job (apply keyframes only under `_motionSafe`). The rule now has a consumer: `packages/tokens/scripts/build-native-tokens.ts` reads these objects (and resolves the semantic references per theme) to write the React Native theme `@flump/tokens/native`; anything it cannot translate (a unit other than `px`, `rem` or `ms`, a non-bezier easing, an unresolved reference) fails the build of that file and its tests.

## Unknown values: "Not set" (D16)

A missing or unknown figure renders the text `Not set`, never `0`, `NaN`, `-` or an empty cell. Applies to every numeric textStyle consumer (KPIs, tables, forms).

## Density

`compact` is a Panda condition (`[data-density=compact] &`, in `panda.config.ts` and the preset). Semantic tokens `spacing.density.{controlPadY,controlPadX,rowPadY,cardPad,gap}` and `sizes.density.control.{sm,md,lg}` take `{ base: comfortable, _compact: compact }`. Usage: `<section data-density="compact">` then `py: "density.rowPadY"`, `height: "density.control.md"`. Comfortable control heights are 32/40/48px, compact 28/32/40px. `sizes.touch` (44px) never shrinks; compact is a pointer-density mode, so keep touch targets on coarse pointers.

## Fonts

Three roles, defined once in `fontFamilies` (`typography.ts`): `fonts.body`, `fonts.heading`, `fonts.numeric` (aliases body). Legacy `fonts.sans`, `fonts.display`, `fonts.mono` remain; `fonts.mono` is the system monospace stack (`ui-monospace, SFMono-Regular, Menlo, monospace`). JetBrains Mono was removed 2026-11-12: the app bundles exactly two fonts. The owner has not picked a typeface; Inter (body/numeric) and Plus Jakarta Sans (heading) are kept.

Self-hosting: `@fontsource-variable/{inter,plus-jakarta-sans}` (pinned 5.3.0) are dependencies of `packages/ui`, loaded by `packages/ui/src/fonts/fonts.css` (weight axis only, `font-display: swap`) and exported as `@repo/ui/fonts.css`. Apps adopt it in the later web-adoption task: add `import "@repo/ui/fonts.css";` to the root, and delete the Google Fonts `<link>` tags. Nothing is changed in `apps/web` or `apps/marketing` yet.

**Swap procedure:** (1) edit the relevant entry in `fontFamilies` in `typography.ts`; (2) change the matching `@import` in `fonts.css` and the dependency in `packages/ui/package.json`. Run `bun run --cwd packages/ui generate`.

## textStyles

`display`, `heading.{xl,lg,md,sm}`, `body.{lg,md,sm}`, `label.{md,sm}`, `numeric.{hero,kpi,lg,md,sm,unset}`. Rules (enforced by tests): 12px minimum, line heights 1.2 to 1.6, fluid `clamp()` only on `display`, `heading.xl` and `numeric.hero`, numeric styles always `tabular-nums`, weights at most 700, no uppercase or caps tracking, display/headings use the heading face and the rest use the body face. E16 additions are described under "E16 foundations" below.

## Motion and elevation

Durations: instant 0ms, fast 120ms, base 200ms, slow 320ms. Easings: standard, enter, exit. Keyframes: `fadeIn`, `slideUp`, `scaleIn`, `shimmer`. z-index (one scale, every preset-panda key redefined so nothing leaks through with a stale value): hide -1, base 0, docked 5, sticky 10, header 20, banner 25, dropdown 30, overlay 40, modal 50, popover 55, toast 60, tooltip 65, skipLink 70. No app or package consumes the z-index tokens yet: every existing `zIndex` is a numeric literal (for example 50/60 in dialogs, 80/90/100 in mobile nav, 1000 in AddDebtDialog, 9999/10000 in WidgetSettingsModal and MonthlyBalanceCheckInDrawer), so nothing breaks, but those literals do not follow this scale and should move to tokens during web adoption.

Elevation keys `xs`, `card`, `raised`, `overlay`, `focus`, all with `_dark`. `cardHover` and `floating` remain as aliases. The primitive `shadows.xs` moved into the semantic set (same name, now themed).

Since Midnight and Mint (24 Nov 2026) light shadows use the deep-green ink `rgba(15, 42, 42, a)` instead of the warm ink; the rest of this paragraph stands. Round 5 treatment: light shadows are warm-tinted with the warm charcoal ink (`rgba(43, 38, 32, a)`, also the primitive `cardLight`/`cardHoverLight`/`floatingLight`), never blue-grey slate; strength rises xs < raised < overlay. Dark elevates by lighter surface (the `surface.*` dark steps) plus a hairline: an inset top highlight and a 1px outer ring (`0 0 0 1px rgba(255,255,255,.05)`), with a modest black shadow (alpha at most 0.3, was 0.4). Parity is enforced by `tokens.foundations.test.ts` (every key has `_dark`, warm ink only, ring present).

## Overlay stacking

Numeric literals (not the z-index tokens above) until web adoption moves them. Higher sits on top.

| Layer                  | z-index |
| :--------------------- | :------ |
| Dialog, Sheet overlay  | 200     |
| Dialog, Sheet content  | 201     |
| Toast                  | 210     |
| Popover, Menu, InfoTip | 250     |
| Tooltip                | 260     |

Popover, Menu and Tooltip sit above dialogs so they work inside a dialog.

## Radii (round 5, tied to density)

Semantic `radii` (`densityRadii` in `layout.ts`, registered under `semanticTokens.radii`) reuse the primitive key names, so every existing `borderRadius: "xl"` / `rounded: "md"` picks up the new look with no component edit. `base` is comfortable, `_compact` is the `[data-density=compact] &` condition.

| Key       | Comfortable | Compact | Note                                                   |
| --------- | ----------- | ------- | ------------------------------------------------------ |
| `sm`      | 6px         | 4px     |                                                        |
| `md`      | 8px         | 6px     | buttons, inputs, slider badge                          |
| `lg`      | 12px        | 8px     | segmented tab thumb                                    |
| `xl`      | 16px        | 8px     | Card, KpiCard, Table, CollapsibleDrawer, SegmentedTabs |
| `2xl`     | 24px        | 12px    | section trays, dialogs                                 |
| `control` | 8px         | 6px     | additive alias of `md`                                 |
| `card`    | 16px        | 8px     | additive alias of `xl`                                 |
| `tray`    | 24px        | 12px    | additive alias of `2xl`                                |

Aliases repeat literal values rather than `{radii.xl}`: a CSS variable that references another variable is resolved where it is declared (`:root`), so a reference would not follow `data-density` on a descendant. `xs`, `none` and `full` are unchanged. Compact is no larger than comfortable for every key (tighter for all current keys), and ordering `sm <= md <= lg <= xl <= 2xl` holds non-strictly within each density: in compact `lg` and `xl` are both 8px (tests in `tokens.foundations.test.ts`). Known follow-ups: hard-coded `px` radii in `packages/ui/src/calculators/*` (4, 6, 8, 10, 12px literals) and in `apps/web` inline styles do not follow density (migrate to `card`, `tray` or `control`); this belongs to the screen migration (no screen changes in this PR).

## Colour changes

Current colour values are in the "Midnight and Mint palette" section near the end of this file; the "Round 5 palette" section (Direction C: teal, sand, warm charcoal) is kept as history. The earlier direction A values (indigo primary, ink-blue neutrals) no longer exist; `slate` and `indigo` primitives remain (indigo only for `status.info`). Liabilities in charts use apricot (`chart.debt`), never red.

### New keys (since E15 T1)

`surface.scrim`, `surface.hero` (round 5), `chart.series6..8`, `chart.projection`, `chart.band` and `chart.baseline`. Current values are in the round 5 semantic table. Rules that still hold: `surface.scrim` is a backdrop, never a text surface; `chart.band` is a fill behind lines only (composited at least 1.1:1 from the card, and `chart.primary` stays at least 3:1 on it); `chart.projection` is drawn dashed and is at least 15 deltaE from every series; `chart.baseline` is for reference lines.

### Contrast checks (enforced by `tokens.a11y.test.ts`)

Chart series, accents, projection and baseline are at least 3:1 on card, canvas, sunken, subtle and overlay in both themes (lowest measured: 3.07 light, 3.54 dark). Status fills (`status.*.solid`) are at least 3:1 on card, canvas, sunken and subtle:

| Fill     | Light min | Dark min |
| -------- | --------- | -------- |
| positive | 6.07      | 9.44     |
| warning  | 3.35      | 6.30     |
| danger   | 4.38      | 3.04     |
| info     | 4.93      | 5.24     |
| neutral  | 4.04      | 5.30     |

### Status fills and white text (primary.foreground)

`primary.foreground` is white in both themes. Measured ratios on `status.*.solid`:

| Fill                    | Light | Dark | May carry white text? |
| ----------------------- | ----- | ---- | --------------------- |
| `status.positive.solid` | 7.74  | 1.51 | Light only            |
| `status.warning.solid`  | 4.27  | 2.26 | Never                 |
| `status.danger.solid`   | 5.58  | 4.69 | Both                  |
| `status.info.solid`     | 6.29  | 2.72 | Light only            |
| `status.neutral.solid`  | 5.15  | 2.68 | Light only            |

`warning.solid` (both themes) and `positive`, `info`, `neutral` solids in dark must never carry white text. Use `status.*.bg` with `status.*.text` for labelled badges. The allowed pairs are `PRIMARY_FOREGROUND_OK`; the forbidden ones are asserted below 4.5 in the tests. `text.onContrast` is also asserted at 4.5:1 on `surface.contrast`, `surface.hero` and `status.danger.solid`.

## Visible changes for users (round 5)

- **Palette:** warm sand (light) and warm charcoal (dark) neutrals replace the cool ink-blue; the accent and focus ring are teal; links, selected states and primary buttons are teal.
- **Status colours:** positive is a leaf green clearly apart from the teal accent; info is a muted blue (owner, 22 Dec 2026; it was indigo); liabilities and debt are apricot.
- **Charts:** eight series tuned for colour-blind readers (see below); forecasts use a dashed brown (light) or pale apricot (dark) projection line and a teal band.
- **Hero:** the dashboard net-worth card and the mortgage overpayment "Time shaved off" card (or "Bullet balance reduced" for interest-only, which saves no time) are now the page's single deep-teal headline block (`KpiCard tone="hero"`, figures use `Money tone="onContrast"`). A hero card falls back to the plain card while loading or when the value is unknown, so "Not set" keeps its muted contrast. The dashboard widgets are a follow-up.
- **Unchanged here:** radii, shadows, fonts and every component.

## Font weights

The token scale stops at bold (700). Raw `fontWeight` usage above that, counted with grep over `apps` and `packages` (excluding generated output):

| Weight               | apps/web | apps/marketing | apps/mobile-companion | packages |
| -------------------- | -------- | -------------- | --------------------- | -------- |
| 800                  | 20       | 15             | 18                    | 11       |
| 900                  | 1        | 2              | 13                    | 0        |
| `extrabold` (string) | 0        | 3              | 0                     | 0        |
| `black`              | 0        | 0              | 0                     | 0        |

`apps/web/app/components/home/HomeHero.tsx:121` uses 900. Plus Jakarta Sans variable axis tops out at 800, so 900 clamps to 800 there (Inter does reach 900). Many 800 usages exist; web adoption should map them to `bold` (700) or add an explicit `extrabold` token rather than relying on clamping. Mobile-companion is React Native and unaffected by the web fonts.

### Colour-vision deficiency

Adjacent series pairs are checked with Machado full-severity protan, deutan and tritan simulation and CIE76 deltaE. Threshold: 15 (a just-noticeable difference is about 2.3, so this is roughly six JNDs). Measured minimum across adjacent pairs (series order: teal, sage, apricot, purple, rose, blue, olive-gold, grey):

| Theme | Protanopia       | Deuteranopia     | Tritanopia       |
| ----- | ---------------- | ---------------- | ---------------- |
| Light | 17.9 (series5-6) | 24.6 (series1-2) | 18.2 (series7-8) |
| Dark  | 16.1 (series1-2) | 18.8 (series1-2) | 21.8 (series1-2) |

Non-adjacent series (for example 3 and 7, both warm) can look alike under CVD; they are at least 15 apart under normal vision (tested). Charts must still add direct labels, markers or dashes so no pair relies on colour alone. `chart.projection` is at least 15 deltaE from every series under normal vision and is also drawn dashed.

## Midnight and Mint palette (current, 24 Nov 2026)

Owner decision: Midnight (dark) and Mint (light) replace Direction C, because the old look closely resembled another company's site (no copying was found; the owner wants a distinct look). Reasons and light rules: [`docs/ux/STYLE-GUIDE.md`](../../ux/STYLE-GUIDE.md) section 14; full light and dark values: section 2.2 there; mock-ups: [`docs/design/midnight-mint/`](../midnight-mint/README.md). Values live in `packages/tokens/src/index.ts`, which wins over any table.

Primitives: `mint` (replaces `sand`: light neutrals, the mint fill `400`, charcoal `800`, deep-green ink `900`, off-white `950`), `teal` (`600` `#0b6b5d`, `700` `#084f45`) and the Midnight `dark.*` set (canvas `#14171c`, sunken `#0f1216`, card `#1d2128`, borders `#303740` / `#3a424e`, text `#f1eee8`, muted `#a9afb9`, mint `#6fd0ba`, ink on mint `#0e1a17`, pink `#e3b5d1`).

Meanings that changed:

| Token                          | Light                 | Dark                  | Meaning now                                                                                                        |
| ------------------------------ | --------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `surface.hero`                 | `#6fd0ba`             | `#1d2128`             | Solid mint with dark ink in light; a card with a `border.hero` edge and a mint figure in dark                      |
| `text.onHero` (new)            | `#0f2a2a`             | `#f1eee8`             | Text on `surface.hero`: 8.24:1 light, 13.95:1 dark                                                                 |
| `text.heroFigure` (new)        | `#0f2a2a`             | `#6fd0ba`             | The headline figure on `surface.hero`: 8.24:1 light, 8.77:1 dark                                                   |
| `text.onContrast`              | `#f8fcfa`             | `#f8fcfa`             | Text on `surface.contrast` (charcoal) only, no longer on the hero                                                  |
| `primary`                      | `#0b6b5d`             | `#6fd0ba`             | Links, outline buttons, focus ring; mint fails as text on light grounds (1.62:1 on the canvas), so light uses teal |
| `primary.emphasis` (new)       | `#084f45`             | `#9be3d2`             | Link hover                                                                                                         |
| `primary.solid` / `foreground` | `#14171c` / `#f8fcfa` | `#6fd0ba` / `#0e1a17` | Primary button: charcoal with off-white in light, mint with dark ink in dark                                       |
| `accent`                       | `#1d5f73`             | `#e3b5d1`             | Deep blue-teal in light, so damson leads nowhere in light; soft pink in dark for small accents only                |
| `border.hero` (new)            | `#6fd0ba`             | `#3a424e`             | The edge of `surface.hero`                                                                                         |
| `border.section` (new)         | `#0f2a2a`             | `#737c88`             | The dark rule under an app section title                                                                           |

Contrast figures above are WCAG ratios worked from the hex values; `tokens.a11y.test.ts` asserts each pair at 4.5:1 for text and 3:1 for marks.

## Round 5 palette (Direction C, superseded on 24 Nov 2026)

Source: the `--*` variables of `docs/design/e15/directions/c/index.html` (light `:root`, dark `[data-theme="dark"]`). Primitives: `sand` (replaces `ink`), `teal`, the warm `dark.*` set; `indigo` stayed for `status.info` only (a muted blue since 22 Dec 2026). Component code is unchanged: semantic names are the same, plus the new `surface.hero`.

**Supersedes** the "Colour changes" and "Measured contrast" tables above for the colour values (they describe direction A). Contrast figures that matter are re-asserted by `tokens.a11y.test.ts`.

### Semantic table (light / dark)

| Token                                        | Light                                         | Dark                                          |
| -------------------------------------------- | --------------------------------------------- | --------------------------------------------- |
| `surface.canvas`                             | `#f5f1ea`                                     | `#1d1a17`                                     |
| `surface.card`                               | `#fffdf9`                                     | `#272320`                                     |
| `surface.sunken`                             | `#eae3d8`                                     | `#171412`                                     |
| `surface.subtle`                             | `#f0ebe2`                                     | `#2e2a26`                                     |
| `surface.overlay`                            | `#ffffff`                                     | `#36322d`                                     |
| `surface.contrast`                           | `#22302c`                                     | `#3a352f`                                     |
| `surface.hero` (new)                         | `#12483f`                                     | `#1b5448`                                     |
| `surface.scrim`                              | `rgba(43,38,32,.4)`                           | `rgba(8,6,4,.6)`                              |
| `text.primary` / `secondary` / `muted`       | `#2b2620` / `#564f46` / `#6a6258`             | `#f4efe7` / `#cbc3b7` / `#a59d90`             |
| `text.onContrast`                            | `#f6f1e8`                                     | `#fffdf9`                                     |
| `border` / `subtle` / `strong` / `input`     | `#dcd4c8` / `#e8e1d6` / `#b5ab9c` / `#867c6e` | `#3b362f` / `#302c27` / `#5c554a` / `#8f8678` |
| `border.focusRing`, `primary`                | `#0f6b5e`                                     | `#6fd0ba`                                     |
| `primary.solid`                              | `#0f6b5e`                                     | `#0f6b5e` (deep teal in both themes)          |
| `primary.hover`                              | `#0a564b`                                     | `#0a564b`                                     |
| `primary.subtle` / `border`                  | `#e1f0eb` / `#9ccfc2`                         | `#1e3b35` / `#2e6055`                         |
| `primary.foreground`                         | `#ffffff`                                     | `#ffffff`                                     |
| `status.positive` text / bg / border / solid | `#3e6b12` / `#eaf3da` / `#bcd68f` / `#3a5c08` | `#a8d86a` / `#1d3a22` / `#34603a` / `#c5de4c` |
| `status.warning`                             | `#8a4a08` / `#fcebd2` / `#ebc38a` / `#b06a10` | `#f2b873` / `#3b2c16` / `#6b4b1e` / `#e0a04a` |
| `status.danger`                              | `#a13a2b` / `#fbe5e0` / `#e8b0a4` / `#b64030` | `#f4a593` / `#3d221d` / `#74403a` / `#be5337` |
| `status.info` (then indigo)                  | `#3730a3` / `#eef0ff` / `#c7c9f7` / `#4f46e5` | `#a5a8ff` / `#1b1e4a` / `#3b3f8f` / `#8f92ff` |
| `status.neutral`                             | `#564f46` / `#ece6dc` / `#c9c0b2` / `#766c5f` | `#cbc3b7` / `#2e2a26` / `#4a443b` / `#a59d90` |
| `chart.primary`, `series1`                   | `#0f6b5e`                                     | `#5cc4ae`                                     |
| `chart.wealth`, `series2`                    | `#64885c`                                     | `#9ad0a0`                                     |
| `chart.debt` (apricot), `series3`            | `#c26a18`                                     | `#eda45f`                                     |
| `chart.accentPurple`, `series4`              | `#7e67a8`                                     | `#a98fe0`                                     |
| `series5`                                    | `#b03f6a`                                     | `#e58aa2`                                     |
| `chart.accentCyan`, `series6`                | `#2f7fa0`                                     | `#6db5d6`                                     |
| `chart.warning`, `series7`                   | `#94750f`                                     | `#e3b452`                                     |
| `series8`                                    | `#7a7064`                                     | `#a59d90`                                     |
| `other` (24 Dec 2026)                        | `#758f9d`                                     | `#7c8cae`                                     |
| `chart.projection` (dashed)                  | `#6b3f2a`                                     | `#ffd2a8`                                     |
| `chart.band` (teal alpha)                    | `rgba(15,107,94,.14)`                         | `rgba(92,196,174,.15)`                        |
| `chart.baseline`                             | `#867c6e`                                     | `#8f8678`                                     |
| `chart.grid`                                 | `rgba(43,38,32,.08)`                          | `rgba(244,239,231,.08)`                       |

### `surface.hero`

One deep-teal headline block per page (the headline figure). Text on it uses `text.onContrast`: 9.22:1 light, 8.58:1 dark (asserted at 4.5:1). The block is at least 1.5:1 against canvas and card and at least 20 deltaE from every page surface. Not for KPI cards, chart areas or full-page bands.

### Deviations from the mockup values (forced by the matrix, `KNOWN_FAILURES` stays empty)

- `primary` dark is the mockup's real `#6fd0ba`, not the plan's stand-in `#5cc4ae` (which is the mockup's dark `primary-solid`); `chart.primary` dark is `#5cc4ae`. `primary.solid` is deep teal in both themes (white on `#5cc4ae` is 2.11:1), so the mockup's dark `primary-solid` and `primary-foreground` (`#0c2823`) are not used.
- `surface.sunken` light `#eae3d8` (mockup `#ece6dc`): canvas, subtle and sunken were 1.8 to 2.3 deltaE apart; now every surface pair is at least 2.0. `border.input` light `#867c6e` (mockup `#8c8274` gave under 3:1 on the darker sunken). `surface.overlay` dark `#36322d` (mockup `#312d28` was 1.5 deltaE from subtle).
- Dark `surface.contrast` stays a dark fill (`#3a352f`), not the mockup's inverted light fill, because `text.onContrast` must be light on the dark `surface.hero`. Dark `text.onContrast` is `#fffdf9` (mockup `#1d1a17` is the inverted value): `status.danger.solid` dark has to be both at least 3:1 on `surface.subtle` and at least 4.5:1 under a light label, which only a near-white label allows (window of about 0.005 relative luminance, `#be5337`).
- Status solids: `warning.solid` light `#b06a10` (mockup `#c77a1b` under 3:1 on canvas, subtle, sunken), `danger.solid` light `#b64030` and dark `#be5337` (mockup values fail the onContrast and white-label pairs), `neutral.solid` light `#766c5f` (white label), `positive` is new (see below).
- Chart: `wealth` `#64885c` / `#9ad0a0` (mockup `#4a9a7c` was 2.7:1 on the darker sunken light surface, and the mockup dark `#93cba8` was 14.8 deltaE from primary); `debt` light `#c26a18` and `warning` `#94750f` to keep 3:1 on sunken; series4 to 6 reordered (purple, rose, blue) because purple next to blue collapses under protan simulation (11 deltaE); `chart.band` uses the mockup's alpha (.14 light, .15 dark). `chart.grid` is an alpha of the text colour (`rgba(43,38,32,.08)` light, `rgba(244,239,231,.08)` dark) instead of the mockup's opaque `#e6dfd3` / `#3a352e`, so it composites over any surface; on the card it lands within a few levels of the mockup hex. `chart.projection` is `#6b3f2a` / `#ffd2a8` (the mockup's `#9a5210` / `#f5b987` was 14.8 / 14.6 deltaE from `chart.debt`). `status.positive.solid` is `#3a5c08` / `#c5de4c`, chosen so it is at least 15 deltaE from primary and wealth under protan, deutan and tritan. The debt hue test now allows 25 to 50 degrees (apricot is about 29).

### Distinctness measurements (CIE76 deltaE unless stated)

| Pair                                                                          | Light                     | Dark                      |
| ----------------------------------------------------------------------------- | ------------------------- | ------------------------- |
| `chart.wealth` vs `chart.primary` (normal / protan / deutan / tritan)         | 24.3 / 22.3 / 24.6 / 18.5 | 19.5 / 16.1 / 18.8 / 21.8 |
| `status.positive.solid` vs `primary` (normal / protan / deutan / tritan)      | 39.6 / 40.4 / 38.9 / 17.4 | 64.6 / 67.7 / 64.2 / 38.6 |
| `status.positive.solid` vs `chart.wealth` (normal / protan / deutan / tritan) | 26.9 / 27.5 / 25.5 / 18.2 | 48.0 / 52.3 / 46.9 / 20.0 |
| `chart.projection` vs nearest series                                          | 25.7 (series8)            | 25.9 (series3)            |
| `chart.debt` vs `chart.primary`                                               | 81.9                      | 71.1                      |

`status.positive.solid` hue is about 80 degrees (leaf), `primary` about 170 (teal). Adjacent series pairs still clear the CVD threshold of 15 (existing test); all eight series are pairwise at least 15 under normal vision.

### Page surface separation

Every pair of canvas, card, sunken, subtle and overlay is at least 2.0 deltaE (about one just-noticeable difference) in both themes; light card and overlay (`#fffdf9` vs `#ffffff`) are the closest pair at 2.2, and rely on elevation for separation. Light surfaces are warm (red channel at least blue), as are dark.

## E16 foundations (PR 1)

From `docs/design/e16-polish/PLAN.md` sections 4.1 to 4.3 and 4.7. The `status.info` retune (owner decision D12) is not part of this change: indigo stayed until the owner decided. Decided 22 Dec 2026: a muted blue, `#2a4a86` / `#e2ebfe` / `#b7c5df` / `#4567a6` (text, bg, border, solid) in light and `#a9c4ea` / `#1c2b44` / `#3d5478` / `#82a6da` in dark.

### Domain tints (`surface.tint.*`, D16 option a)

Values below are as of E16. The tints were retuned for Midnight and Mint; current values are in STYLE-GUIDE section 2.2.

| Token                  | Light     | Dark      | Domain                       |
| ---------------------- | --------- | --------- | ---------------------------- |
| `surface.tint.teal`    | `#dcede6` | `#1f322d` | net worth, mortgage, pension |
| `surface.tint.apricot` | `#fae5cc` | `#36291b` | debt                         |
| `surface.tint.sage`    | `#e5edda` | `#272f22` | savings                      |

For icon tiles and at most one tinted section per page; never around a `KpiStrip`, a `ScenarioZone` or a chart, and never on a KPI card (P9). Measured: `text.primary` 12.2 to 12.5:1, `text.secondary` 6.6 to 8.1:1 and `text.muted` 4.9 to 5.3:1 on every tint in both themes; each tint is at least 6.9 deltaE from every page surface and from the other tints (asserted at 4.5:1 and 2.0). The light values are a step more saturated than the plan's starting points, because the owner asked for more colour in light mode.

### Card separation

`Card`, `KpiCard`, `Table` (classic) and `CollapsibleDrawer` draw their outer edge in `border.DEFAULT` (was `border.subtle`): 1.31:1 against the light canvas, 1.45:1 against the light card (asserted at 1.3:1); `border.subtle` was 1.15:1 and barely visible. The light `cardLight` shadow (behind `shadows.card`) is now `0 1px 2px rgba(43,38,32,.08), 0 4px 14px rgba(43,38,32,.07)`, a contact shadow plus a soft lift, a step stronger than the plan's starting value so cards visibly rise off the sand. Dark is unchanged apart from the slightly stronger hairline edge.

### Type scale

- `fontSizes` `4xl`, `5xl` and `6xl` (36, 48 and 60px) were always generated; the Typography story built its classes with a dynamic `css({ fontSize: key })`, which Panda cannot extract, so those rows fell back to body size. The story now uses one literal class per key, typed against `fontSizes`, and a test checks each key.
- `numeric.hero`: fluid 2.25rem to 3rem, bold, tabular. The one headline figure (`HeroFigure`, PR 2).
- `numeric.unset`: body size, regular, tabular, used with `text.muted` for "Not set" so it never outranks a real value (P3).
- `label.sm` no longer sets letter spacing (sentence case labels, P7.3). `numeric.kpi` remains the only KPI value style.

### Page template (P13)

`sizes.page.max` 1200px. `spacing.page.gutter.{sm,md,lg}` 16, 24 and 40px (base, `md`, `lg`); `spacing.page.top.{sm,lg}` 20 and 32px; `spacing.page.section` 32px. `PageBody` (PR 2) is the only consumer.

### Laws

- `scripts/check-style-literals.ts` (in `check:laws`, baseline `scripts/style-literals-baseline.json`): per file, raw `fontSize` values outside the `fontSizes` keys, `fontWeight` above 700, literal transition or animation durations, and inline `style=` in `apps/web` and `apps/marketing`. Counts may only shrink. At the first baseline: 123 raw font sizes in 35 files, 18 heavy weights in 11, 52 literal durations in 32 and 99 inline styles in 21.
- `scripts/check-design-tokens.ts` also counts `status.info` inside the `ProjectionNotice` and `ScenarioZone` recipes (3 in `ProjectionNotice` today, in the baseline; PR 2 moves disclaimers to the quiet note style).
- `architecture.laws.test.ts`: a shrinking list of files outside `components/core` that import a legacy `FLP*` component, and the five-file rule for `HeroFigure`, `IconTile` and `PageRules` wherever they land.
