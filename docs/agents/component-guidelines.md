# Component Creation & Editing Guidelines for Agents

Use this guide whenever creating, refactoring, or editing React UI components across `packages/ui`, `apps/web`, and `apps/marketing`.

---

## 1. Colocated 4-File Directory Structure

> Feature-internal web components (used only inside one `apps/web/app/features/<domain>`) need only `.tsx`, `.styles.ts` and `.test.tsx`; a story is required only if interactive and not covered by a parent story. `packages/ui` and shared components always need all four (AGENTS.md Law 1, D3-C).

Create every component inside its own `PascalCase` directory with all 4 colocated files, and no `index.ts` barrel:

```text
ComponentName/
├── ComponentName.tsx          # Pure React implementation (zero inline style={{}} props)
├── ComponentName.styles.ts    # Panda CSS cva / sva recipes using canonical semantic tokens
├── ComponentName.stories.tsx  # Storybook 8 visual states + play() interaction test
└── ComponentName.test.tsx     # Vitest unit & interaction test
```

No barrel (owner, 9 December 2026): importers name the defining file, `import { ComponentName } from "../ComponentName/ComponentName"` and `import { componentNameRecipe } from "../ComponentName/ComponentName.styles"`. A new `index.ts` or `index.tsx` in a component directory fails `architecture.laws.test.ts` and `scripts/no-barrels.test.ts`.

Where components belong:

- **Shared primitives, patterns, and calculators**: `packages/ui/src/{foundations|primitives|patterns|calculators}/ComponentName/`
- **Web feature components**: `apps/web/app/features/<feature-domain>/components/ComponentName/`
- **Marketing components and pages**: `apps/marketing/src/{components|pages}/ComponentName/`

Register new component directories in `packages/ui/src/tokens/architecture.laws.test.ts` so CI verifies the 4-file invariant and token boundaries on every run.

---

## 2. Canonical Semantic Tokens & Styling (`ComponentName.styles.ts`)

Author all component styles in `ComponentName.styles.ts` using Panda CSS `cva` or `sva` from `@repo/ui/styled-system/css` (or `@repo/ui/styled-system/patterns` for `flex`, `grid`, `stack`).

### Canonical Token Namespaces

Use **only** these 7 semantic token namespaces (`packages/tokens/src/index.ts`, re-exported by `@repo/ui`):

| Namespace   | Allowed Tokens                                                                                                                                                                                                                        | Typical Usage                                                                                                                                                                                                  |
| :---------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `surface.*` | `surface.canvas`, `surface.card`, `surface.sunken`, `surface.subtle`, `surface.overlay`, `surface.contrast`, `surface.scrim`, `surface.hero`, `surface.hover`                                                                         | Page backgrounds, elevated cards, inset wells, charcoal footer and markers, the one headline block, a row's hover layer on a card                                                                              |
| `text.*`    | `text.primary`, `text.secondary`, `text.muted`, `text.onContrast`, `text.onHero`, `text.heroFigure`                                                                                                                                   | Headings, body copy, captions, text on `surface.contrast`, text and the figure on `surface.hero`                                                                                                               |
| `border.*`  | `border.DEFAULT`, `border.subtle`, `border.strong`, `border.input`, `border.focusRing`                                                                                                                                                | Card borders, table dividers, form inputs, focus rings                                                                                                                                                         |
| `primary.*` | `primary` (`DEFAULT`), `primary.solid`, `primary.hover`, `primary.subtle`, `primary.border`, `primary.foreground`                                                                                                                     | Brand CTAs, active tabs, accent badges, primary links. `primary.solid` (and `primary.hover`): fill behind `primary.foreground` only (text-labelled fills); graphic-only fills use `primary` or `chart.primary` |
| `status.*`  | `status.{positive\|warning\|danger\|info\|neutral}.{text\|bg\|border\|solid}`                                                                                                                                                         | Semantic badges, alerts, trend indicators, status dots                                                                                                                                                         |
| `chart.*`   | `chart.primary`, `chart.wealth`, `chart.debt`, `chart.warning`, `chart.accentPurple`, `chart.accentCyan`, `chart.accent`, `chart.grid`, `chart.series1`..`series8`, `chart.other`, `chart.projection`, `chart.band`, `chart.baseline` | Data visualisations and chart series (see `docs/design/data-viz.md`)                                                                                                                                           |
| `accent.*`  | `accent` (`DEFAULT`), `accent.subtle`, `accent.border`, `accent.onHero`. Decoration and wayfinding only: never a figure, button, link or notice, and never good or bad (STYLE-GUIDE 2.6)                                              |

### Styling Rules

- **Use `cva` variants instead of inline styles**: Express dynamic state (`active`, `tone`, `size`) via `cva` variants rather than `style={{ ... }}` props, raw hex codes, `var(--colors-...)`, or primitive scale tokens (`slate.*`, `indigo.*`, `emerald.*`).
- **Tabular numerals on financial data**: Set `fontVariantNumeric: "tabular-nums"` on every recipe displaying currency figures, percentages, dates, tax bands, or slider badges.
- **Asset vs liability polarity**: Style decreasing liability balances (`Mortgage`, `Loan`, `Credit Card`) with `status.positive.*` and increasing liability balances with `status.danger.*`, while keeping the directional arrow (`↑` / `↓`) faithful to the numeric change.

### New colour keys (E15)

| Key                        | Use                                                                    |
| :------------------------- | :--------------------------------------------------------------------- |
| `surface.scrim`            | Modal and drawer backdrop only. Never a text surface.                  |
| `chart.series6`..`series8` | Extra series colours. Pair with a marker, dash or direct label.        |
| `chart.other`              | Everything else in a split. Never an account or a category of its own. |
| `chart.projection`         | Forecast line. Always dashed.                                          |
| `chart.band`               | Confidence-band fill behind lines. Never a line.                       |
| `chart.baseline`           | Reference lines (targets, zero line, prior year).                      |

Full values and measured contrast are in `docs/design/e15/tokens.md`.

### Typography (`textStyle`)

Use `textStyle` instead of ad hoc `fontSize` / `fontWeight` / `lineHeight`: `display`, `heading.{xl,lg,md,sm}`, `body.{lg,md,sm}`, `label.{md,sm}`, `numeric.{kpi,lg,md,sm}`. The numeric styles already set `tabular-nums` and the numeric font; use them for currency, percentages and dates (and still apply `fontVariantNumeric: "tabular-nums"` explicitly where the style is not used, as the check scripts look for it).

### Motion

Animate only under `_motionSafe` so the operating-system reduced-motion setting wins, using the duration and easing tokens (`fast`, `base`, `slow`; `standard`, `enter`, `exit`) and the shared keyframes (`fadeIn`, `slideUp`, `scaleIn`, `shimmer`). For a "show more" button use `DisclosurePanel`, and for a menu placed by its own CSS `FloatingPanel`: both close the way they opened (STYLE-GUIDE 11.1), and content you add must stay rendered while they leave. Draw a chart inside `ChartFigure`, which draws its marks in once a visit, and leave Recharts' own animation off; a list of the person's own rows is a `DataList`, which makes room for a new row; `usePrefersReducedMotion()` is available for other JavaScript-driven motion.

```ts
css({
  _motionSafe: {
    animationName: "fadeIn",
    animationDuration: "slow",
    animationTimingFunction: "enter",
  },
});
```

**Marketing motion hooks** (`packages/ui/src/hooks`, slice F4 of `docs/design/motion/ROLLOUT-PLAN.md`). Pure logic with no animation library; GSAP and three.js stay in `apps/marketing` (`check-motion-imports`). All four do nothing under reduced motion.

- `useChangeover(initial, durations?)` returns `{ phase, shown, target, queued, trigger }`. Phases run rest, leaving, beat, arriving, rest over `disclosure`, `stagger` and `entry`; a trigger mid-way queues the latest target and never reverses (MK2). `changeoverReducer` is the pure machine.
- `useCountUp(value, { inView, from?, format? })` and `useGlide(value, { format? })` return `{ display, displayText, text, moving }`. Render `text` for assistive technology and `displayText` with `aria-hidden`, in tabular figures; `text` is final from the server render. Count-up runs once on first view for a fixed "Example" figure; glide runs only on input change, never on mount (MK13, MK10). Never on a real figure in the apps.
- `useTiltLight({ tilt?, maxDeg? })` returns a callback ref and writes `--tilt-rx`, `--tilt-ry`, `--light-x`, `--light-y` and `data-tilt-light` for the card's styles: up to six degrees, mouse only. `tilt: false` keeps a still light, the apps' tier A (AT3).
- `useScenePower()` returns `{ mode: "live" | "still", reason, reportFps }` from `decideScenePower` (reduced motion, data saver, under 4 GB or 4 cores, no WebGL, WebGL drawn without a graphics chip, under 28 fps; MK11). It is `still` until mounted. `createFrameRateCheck()` is the scene loop's frame rate check.

### Elevation

Use the semantic shadow keys `xs`, `card`, `raised`, `overlay`, `focus` (`boxShadow: "card"`). They are themed for dark mode. Do not write raw `boxShadow` values.

### Icons

Use the `Icon` primitive (`import { Icon } from "@repo/ui"`). In apps/web and packages/ui glyphs come from `@flump/icons/web`, and only the direction glyphs (chevrons, arrows, close, tick, external link, minus) from `lucide-react` (G16, `scripts/check-lucide-imports.ts`); the marketing site's own imports stay on `lucide-react`, while shared `@repo/ui` components it renders carry the stamp glyphs (its global stylesheet repeats the forced-colours line-form rule). Do not add `react-icons` imports: `bun run check:laws` fails if a file gains one (baseline `scripts/react-icons-baseline.json` can only shrink). Icons are decorative (`aria-hidden`) unless they carry meaning alone, in which case pass `label`. Icon-only buttons take the label on the button. Mapping table: `docs/design/e15/iconography.md`.

### Prop vocabulary

Components expose `variant` (visual treatment: `solid | subtle | outline`), `tone` (meaning: `neutral | positive | warning | danger | info`) and `size` (`sm | md | lg`). Do not introduce `kind`, `color`, `intent` or a visual `type` prop.

### Density

Compact density is a Panda condition: `_compact` (`[data-density=compact] &`). Put `data-density="compact"` on a section (simulators, tables, account lists), then use `py: "density.rowPadY"`, `height: "density.control.md"` and the other `spacing.density.*` / `sizes.density.*` tokens, which switch with the condition. Keep 44px touch targets (`sizes.touch`) on coarse pointers.

### Unknown values: "Not set"

A missing or unknown figure renders the text `Not set`, never `0`, `NaN`, `-` or an empty cell. Applies to KPIs, table cells, form read-outs and chart tooltips.

---

## 3. Progressive Disclosure & Layout Primitives

Import and compose shared layout patterns from `@repo/ui`:

- **Top-level page metrics (`<KpiStrip>`)**: Render up to 4 top-level KPIs in a single horizontal row (`lg:grid-cols-4` or `3`).
- **Interactive calculators (`<SimulatorSplitLayout>`)**: Place sticky parameter controls in the left column (`lg:col-span-5` or `4`) and live charts/outcomes in the right column (`lg:col-span-7` or `8`).
- **Numeric slider controls (`<SliderField>`)**: Render label top-left, compact editable value pill top-right, and range track below.
- **Schedules and ledgers > 8 rows (`<CollapsibleDrawer>` / `<Tabs>`)**: Place amortisation tables, 12-month ledgers, and multi-year tax schedules inside a `<CollapsibleDrawer>` (collapsed by default) or a secondary `<Tabs>` panel.
- **Portals for overlays**: Mount dialogs, drawers, and bottom sheets via Radix `<Dialog.Portal>` so parent `backdrop-filter` or `transform` styles do not trap `position: fixed` elements.

---

## 4. UK Domain & Copy Standards (`docs/copy/COPY-GUIDE.md`)

- **British English (`en-GB`)**: Use UK spelling across all UI copy, labels, and comments: `anonymise` / `anonymisation`, `optimise` / `optimisation`, `amortisation`, `modelling`, `categorisation`, `summarise`, `authorise`, `visualise`, `analyse`, `catalogue`, `enrolment`, `favourite`.
- **Sentence case**: Use sentence case for all headings (`h1`–`h4`), buttons, tabs, badges, and table headers. Capitalise only proper nouns and statutory UK acronyms (`HMRC`, `FCA`, `PAYE`, `NI`, `ISA`, `SIPP`, `LTV`, `AER`, `APR`, `EAR`, `POA`, `Section 24`, `Self Assessment`, `Personal Allowance`).
- **Punctuation**:
  - Use spaced en-dashes (`–`) for parenthetical breaks.
  - Use closed en-dashes (`–`) for ranges (`£100k–£125k`, `2025/26–2026/27`, `0–100`).
  - Omit exclamation marks in headings, buttons, badges, and toast confirmations (use `"Copied"` instead of `"Copied!"`).
- **Currency formatting**: Format currency values with `useFormatCurrency()` in `apps/web` or `Intl.NumberFormat("en-GB")` in shared/stateless packages.
- **Deterministic UK financial figures**: Derive example and preview payloads from `@flump/finance-engine` so tax bands, Personal Allowance tapering (£1 lost per £2 above £100,000), and Section 24 relief match HMRC rules.

---

## 5. Testing, Storybook & Accessibility Verification

### Test ID & Accessibility Conventions

1. **Pair `id` and `data-testid` on tested elements**: `apps/web/test/vitest.setup.ts` configures Testing Library with `testIdAttribute: "id"`, whereas Storybook `play()` and `apps/marketing` use `data-testid`. Always set both attributes on elements targeted by tests:

   ```tsx
   <div id="mcp-connection-card" data-testid="mcp-connection-card">
   ```

2. **Radix `<Tabs>` (formerly `SegmentedTabs`) in Vitest JSDOM**: Radix `Tabs.Trigger` activates on pointerdown or keyboard events rather than synthetic `click` in JSDOM. Trigger tab changes in `.test.tsx` with:

   ```ts
   const tab = screen.getByRole("tab", { name: /Active Tokens/i });
   fireEvent.pointerDown(tab, { button: 0 });
   fireEvent.keyDown(tab, { key: "Enter", code: "Enter" });
   ```

3. **Storybook `play()` tests (`ComponentName.stories.tsx`)**:
   - Import `expect`, `userEvent`, `within`, `fn` from `"storybook/test"`.
   - Wrap components that render `<Helmet>` in `<HelmetProvider>` inside the story `decorators`.
   - Verify primary user interactions and assertions inside `play: async ({ canvasElement }) => { ... }`.
4. **No `autoFocus` prop**: Use callback refs or Radix Dialog focus management instead of `autoFocus` to satisfy Oxlint `jsx-a11y/no-autofocus`.

---

## 6. Completion Checklist Before Committing

Run this exact sequence before committing or updating a pull request:

1. Format and lint modified files with Oxfmt and Oxlint:

   ```bash
   bun scripts/lint-fix.ts <modified-files>
   ```

2. Verify architecture and token laws:

   ```bash
   cd packages/ui && bunx vitest run src/tokens/architecture.laws.test.ts
   ```

3. Execute the 4 mandatory monorepo CI gates from the repository root:

   ```bash
   bun run lint
   bun run check-types
   bun run test
   bun run build
   ```

> Chart helpers in `packages/ui/src/charts` (`chartColor`) are the only sanctioned place that emits `var(--colors-chart-*)`, for SVG attributes and chart libraries. Components must not write `var(--colors-*)` themselves.
