/**
 * Builds the React Native theme from the authored tokens (`src/*.ts`). Pure and deterministic:
 * keys are sorted, nothing depends on time or the machine, and the output has no imports.
 * `build-native-tokens.ts` writes the result to `src/native.generated.ts`; the tests regenerate it
 * in memory and compare byte for byte. The translation rules are docs/ux/CROSS-PLATFORM.md section 2.
 */
import { appColourNames, appColourTokens } from "../src/appColours.js";
import {
  colors,
  durations,
  easings,
  fontFamilies,
  fontSizes,
  materialGradients,
  NAV_BREAKPOINT,
  radii,
  semanticTokens,
  shadows,
  sizes,
  spacing,
  stampShadows,
  textStyles,
  zIndex,
} from "../src/index.js";

export type Theme = "light" | "dark";

/** Pixels (points on iOS, dp on Android) per rem. The platform font scale multiplies type sizes. */
const REM = 16;

/**
 * Panda's own breakpoints (from `@pandacss/preset-panda`, not authored here). Mirrored so mobile
 * gets the same steps as numbers; the contract test in packages/ui fails if Panda's change.
 */
const pandaBreakpoints = {
  sm: "40rem",
  md: "48rem",
  lg: "64rem",
  xl: "80rem",
  "2xl": "96rem",
} as const;

/** Superseded shadow aliases kept for web consumers only; mobile gets the named levels. */
const LEGACY_SHADOWS = new Set(["cardHover", "floating"]);

type Node = { [key: string]: unknown };

const isToken = (node: unknown): node is { value: unknown } =>
  typeof node === "object" && node !== null && "value" in node;

/** Flatten a token tree to Panda paths (`surface.canvas`; a `DEFAULT` leaf takes its group's path). */
export function flatten(tree: Node, trail: Array<string> = []): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const [key, child] of Object.entries(tree)) {
    const path = key === "DEFAULT" ? trail : [...trail, key];
    if (isToken(child)) {
      out.set(path.join("."), child.value);
    } else if (typeof child === "object" && child !== null) {
      for (const [p, v] of flatten(child as Node, path)) {
        out.set(p, v);
      }
    }
  }
  return out;
}

/** Natural order: numeric segments compare as numbers, so spacing reads 0, 1, 2 ... 32. */
export function compareKeys(a: string, b: string): number {
  const as = a.split(".");
  const bs = b.split(".");
  for (let i = 0; i < Math.max(as.length, bs.length); i++) {
    const x = as[i];
    const y = bs[i];
    if (x === y) {
      continue;
    }
    if (x === undefined) {
      return -1;
    }
    if (y === undefined) {
      return 1;
    }
    const nx = Number(x);
    const ny = Number(y);
    if (x !== "" && y !== "" && Number.isInteger(nx) && Number.isInteger(ny)) {
      return nx - ny;
    }
    return x < y ? -1 : 1;
  }
  return 0;
}

const sorted = <T>(entries: Iterable<[string, T]>): Array<[string, T]> =>
  [...entries].sort(([a], [b]) => compareKeys(a, b));

/** Pick the comfortable value for a theme. `_compact` is never generated (comfortable only). */
function pick(value: unknown, theme: Theme): unknown {
  if (typeof value === "object" && value !== null && "base" in value) {
    const v = value as { base: unknown; _dark?: unknown };
    return theme === "dark" && v._dark !== undefined ? v._dark : v.base;
  }
  return value;
}

const primitive = new Map<string, unknown>();
for (const [category, tree] of Object.entries({
  colors,
  fontSizes,
  radii,
  shadows,
  sizes,
  spacing,
})) {
  for (const [path, value] of flatten(tree as Node)) {
    primitive.set(`${category}.${path}`, value);
  }
}

const semantic = new Map<string, unknown>();
for (const [category, tree] of Object.entries(semanticTokens)) {
  for (const [path, value] of flatten(tree as Node)) {
    semantic.set(`${category}.${path}`, value);
  }
}

const REF = /\{([^}]+)\}/g;

/** The colours a pick replaces, by path without `colors.` (`appColourTokens`). */
type Picked = Readonly<Record<string, string>>;
const MINT: Picked = {};

/** Replace every `{category.path}` reference with its concrete value for the theme. */
export function resolve(
  value: unknown,
  theme: Theme,
  trail: Array<string> = [],
  picked: Picked = MINT,
): string {
  const raw = pick(value, theme);
  if (typeof raw !== "string") {
    throw new Error(`Cannot resolve token value: ${JSON.stringify(raw)}`);
  }
  return raw.replaceAll(REF, (_, ref: string) => {
    if (trail.includes(ref)) {
      throw new Error(`Circular token reference: ${ref}`);
    }
    const own = ref.startsWith("colors.") ? picked[ref.slice("colors.".length)] : undefined;
    if (own !== undefined) {
      return own;
    }
    const target = semantic.has(ref) ? semantic.get(ref) : primitive.get(ref);
    if (target === undefined) {
      throw new Error(`Unresolved token reference: {${ref}}`);
    }
    return resolve(target, theme, [...trail, ref], picked);
  });
}

/** "16px" -> 16, "1.5rem" -> 24. Any other unit is an error, so a new unit cannot slip through. */
export function toNumber(value: string): number {
  const m = /^(-?[\d.]+)(px|rem)$/.exec(value.trim());
  if (!m?.[1]) {
    throw new Error(`Expected a px or rem length: ${value}`);
  }
  const n = Number(m[1]);
  return m[2] === "rem" ? n * REM : n;
}

const round = (n: number): number => Math.round(n * 100) / 100;

type Fluid = { min: number; max: number };
type Size = number | Fluid;

/** A fixed rem size, or a fluid `clamp(min, preferred, max)` as its two ends. */
export function toSize(value: string): Size {
  const clamp = /^clamp\(\s*([^,]+),[^,]+,\s*([^)]+)\)$/.exec(value);
  if (clamp?.[1] && clamp[2]) {
    return { min: toNumber(clamp[1]), max: toNumber(clamp[2]) };
  }
  return toNumber(value);
}

const scale = (size: Size, factor: number): Size =>
  typeof size === "number"
    ? round(size * factor)
    : { min: round(size.min * factor), max: round(size.max * factor) };

/** "cubic-bezier(0.2, 0.6, 0.2, 1)" -> [0.2, 0.6, 0.2, 1] for Reanimated's Easing.bezier. */
export function toBezier(value: string): [number, number, number, number] {
  const m = /^cubic-bezier\(([^)]+)\)$/.exec(value);
  const parts = m?.[1]?.split(",").map((p) => Number(p.trim())) ?? [];
  if (parts.length !== 4 || parts.some(Number.isNaN)) {
    throw new Error(`Not a bezier: ${value}`);
  }
  return parts as [number, number, number, number];
}

const FAMILY_ROLES = Object.entries(fontFamilies) as Array<[keyof typeof fontFamilies, string]>;

interface TextStyleValue {
  fontFamily: string;
  fontSize: string;
  fontWeight: string;
  lineHeight: string;
  letterSpacing?: string;
  fontVariantNumeric?: string;
}

function nativeTextStyle(style: TextStyleValue) {
  const role = FAMILY_ROLES.find(([, stack]) => stack === style.fontFamily)?.[0];
  if (!role) {
    throw new Error(`Unknown font family: ${style.fontFamily}`);
  }
  const fontSize = toSize(style.fontSize);
  const spacing = style.letterSpacing ?? "0em";
  if (!/^-?\d*\.?\d+em$/.test(spacing)) {
    throw new Error(`letterSpacing must be in em, got "${spacing}"`);
  }
  const em = Number.parseFloat(spacing);
  const ratio = Number(style.lineHeight);
  if (!Number.isFinite(ratio)) {
    throw new Error(`lineHeight must be a unitless ratio, got "${style.lineHeight}"`);
  }
  return {
    fontFamily: role,
    fontSize,
    fontWeight: style.fontWeight,
    lineHeight: scale(fontSize, ratio),
    letterSpacing: scale(fontSize, em),
    ...(style.fontVariantNumeric === "tabular-nums" ? { fontVariant: ["tabular-nums"] } : {}),
  };
}

const COLOR_MIX = /color-mix\([^()]*(?:\([^()]*\)[^()]*)*\)/g;
const TRANSPARENT_MIX = /^color-mix\(in \w+, #([0-9a-f]{6}) ([\d.]+)%, transparent\)$/i;

/**
 * Every `color-mix(in <space>, #rrggbb P%, transparent)` in a value as `rgba(r, g, b, P/100)`, for
 * the native output only: React Native cannot parse color-mix. Mixing a colour with transparent
 * keeps the colour and scales its alpha, in any space. Any other mix is an error, so a new form
 * cannot slip through. The web output keeps the color-mix as authored.
 */
export function toNativeColour(value: string): string {
  return value.replaceAll(COLOR_MIX, (mix) => {
    const [, hex, percent] = TRANSPARENT_MIX.exec(mix) ?? [];
    if (!hex || !percent) {
      throw new Error(`Cannot write ${mix} for native: only a mix with transparent`);
    }
    const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${Number(percent) / 100})`;
  });
}

/** Semantic colour paths, sorted: the `ColorKey` union. */
export const colorKeys = sorted(flatten(semanticTokens.colors as Node)).map(([k]) => k);

function themeColors(theme: Theme, picked: Picked): Record<string, string> {
  return Object.fromEntries(
    colorKeys.map((key) => [key, toNativeColour(resolve(`{colors.${key}}`, theme, [], picked))]),
  );
}

function themeShadows(theme: Theme, picked: Picked): Record<string, string> {
  return Object.fromEntries(
    sorted(flatten(semanticTokens.shadows as Node))
      .filter(([key]) => !LEGACY_SHADOWS.has(key))
      .map(([key, value]) => [key, toNativeColour(resolve(value, theme, [], picked))]),
  );
}

/**
 * The stamp's shadows (gradients.ts) mobile draws too (M1). The bottom bar's pill stays web only:
 * the mobile tab bar draws its own current tab.
 */
const NATIVE_STAMP_SHADOWS = ["stamp", "stampSmall"] as const;

function themeStampShadows(theme: Theme, picked: Picked): Record<string, string> {
  return Object.fromEntries(
    NATIVE_STAMP_SHADOWS.map((key) => [
      key,
      toNativeColour(resolve(stampShadows[key].value, theme, [], picked)),
    ]),
  );
}

/**
 * The material gradients mobile draws (M1), as data a native gradient can draw. `stampSeal` is
 * not among them: its pressed ring is the glyph's ink (`currentColor`), which only the element
 * that draws the layer knows, so no token can hold it as a colour.
 */
const NATIVE_GRADIENTS = ["buttonPrimary", "stampDisc", "tabCurrent"] as const;

interface NativeGradientStop {
  offset: number;
  color: string;
}
export type NativeGradient =
  | { type: "linear"; angle: number; stops: Array<NativeGradientStop> }
  | { type: "radial"; cx: number; cy: number; r: number; stops: Array<NativeGradientStop> };

const round4 = (n: number): number => Math.round(n * 10_000) / 10_000;

/** "#rrggbb" or "rgba(r, g, b, a)" as its channels; anything else is an error. */
function channels(colour: string): [number, number, number] {
  const hex = /^#([0-9a-f]{6})$/i.exec(colour);
  if (hex?.[1]) {
    const h = hex[1];
    return [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
  }
  const rgba = /^rgba\((\d+), (\d+), (\d+), [\d.]+\)$/.exec(colour);
  if (rgba) {
    return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])];
  }
  throw new Error(`Not a hex or rgba colour: ${colour}`);
}

/** Split on top-level commas (not those inside rgba(...)). */
function splitTop(value: string): Array<string> {
  const parts: Array<string> = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (c === "(") {
      depth++;
    } else if (c === ")") {
      depth--;
    } else if (c === "," && depth === 0) {
      parts.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts;
}

/**
 * Colour stops: a first stop without a position sits at 0, a last at 1; any other stop must say
 * where it sits. `transparent` takes its neighbour's colour at alpha 0, as CSS interpolates (in
 * premultiplied alpha, so a fade to transparent never greys); SVG would fade through black.
 */
function toStops(parts: Array<string>): Array<NativeGradientStop> {
  const raw = parts.map((part, i) => {
    const m = /^(#[0-9a-f]{6}|rgba\([^)]*\)|transparent)(?: ([\d.]+)%)?$/i.exec(part);
    if (!m?.[1]) {
      throw new Error(`Cannot write the stop "${part}" for native`);
    }
    const at = m[2] ?? (i === 0 ? "0" : i === parts.length - 1 ? "100" : undefined);
    if (at === undefined) {
      throw new Error(`The stop "${part}" needs a position for native`);
    }
    return { offset: round4(Number(at) / 100), color: m[1] };
  });
  return raw.map((stop, i) => {
    if (stop.color !== "transparent") {
      return stop;
    }
    const near = [...raw.slice(i + 1), ...raw.slice(0, i).reverse()].find(
      (s) => s.color !== "transparent",
    );
    if (!near) {
      throw new Error("A gradient needs a colour that is not transparent");
    }
    return { offset: stop.offset, color: `rgba(${channels(near.color).join(", ")}, 0)` };
  });
}

/**
 * One CSS gradient layer as native data. Linear: the CSS angle in degrees. Radial: only
 * `circle at X% Y%` (farthest-corner), as its centre and radius in fractions of the box; the
 * stamps it draws are square, where a circle of radius r in box fractions is exactly CSS's.
 * Any other form (several layers, sizes, keywords, currentColor) is an error.
 */
export function toNativeGradient(value: string): NativeGradient {
  const m = /^(linear|radial)-gradient\((.*)\)$/.exec(value.trim());
  if (!m?.[2]) {
    throw new Error(`Cannot write ${value} for native: one gradient layer only`);
  }
  const [shape = "", ...rest] = splitTop(m[2]);
  if (rest.some((p) => /gradient\(/.test(p))) {
    throw new Error(`Cannot write ${value} for native: one gradient layer only`);
  }
  if (m[1] === "linear") {
    const angle = /^(-?[\d.]+)deg$/.exec(shape);
    if (!angle?.[1]) {
      throw new Error(`Cannot write the linear gradient angle "${shape}"`);
    }
    return { type: "linear", angle: Number(angle[1]), stops: toStops(rest) };
  }
  const at = /^circle at ([\d.]+)% ([\d.]+)%$/.exec(shape);
  if (!at?.[1] || !at[2]) {
    throw new Error(`Cannot write the radial gradient shape "${shape}"`);
  }
  const cx = Number(at[1]) / 100;
  const cy = Number(at[2]) / 100;
  const r = Math.hypot(Math.max(cx, 1 - cx), Math.max(cy, 1 - cy));
  return { type: "radial", cx: round4(cx), cy: round4(cy), r: round4(r), stops: toStops(rest) };
}

function themeGradients(theme: Theme, picked: Picked): Record<string, NativeGradient> {
  return Object.fromEntries(
    NATIVE_GRADIENTS.map((key) => [
      key,
      toNativeGradient(toNativeColour(resolve(materialGradients[key].value, theme, [], picked))),
    ]),
  );
}

/** Primitive scale merged with the comfortable semantic values of the same category. */
function lengths(category: "spacing" | "radii" | "sizes"): Record<string, number> {
  const merged = new Map<string, number>();
  const prefix = `${category}.`;
  for (const source of [primitive, semantic]) {
    for (const [path, value] of source) {
      if (!path.startsWith(prefix)) {
        continue;
      }
      const key = path.slice(prefix.length);
      // Compact control heights are density-only primitives: mobile is comfortable density.
      if (key.split(".").includes("compact")) {
        continue;
      }
      merged.set(key, toNumber(resolve(value, "light")));
    }
  }
  return Object.fromEntries(sorted(merged));
}

const numbers = (tree: Node, convert: (v: string) => number): Record<string, number> =>
  Object.fromEntries(sorted(flatten(tree)).map(([k, v]) => [k, convert(String(v))]));

const themeSet = (theme: Theme, picked: Picked = MINT) => ({
  colors: themeColors(theme, picked),
  shadows: Object.fromEntries(
    sorted(Object.entries({ ...themeShadows(theme, picked), ...themeStampShadows(theme, picked) })),
  ),
  gradients: themeGradients(theme, picked),
});

/** What differs from `base`, so a colour's set holds only what it changes. */
const changed = <T>(base: Record<string, T>, own: Record<string, T>): Record<string, T> =>
  Object.fromEntries(
    Object.entries(own).filter(([key, v]) => JSON.stringify(v) !== JSON.stringify(base[key])),
  );

function pickedSet(theme: Theme, picked: Picked) {
  const base = themeSet(theme);
  const own = themeSet(theme, picked);
  return {
    colors: changed(base.colors, own.colors),
    shadows: changed(base.shadows, own.shadows),
    gradients: changed(base.gradients, own.gradients),
  };
}

function buildTheme() {
  return {
    light: themeSet("light"),
    dark: themeSet("dark"),
    spacing: lengths("spacing"),
    radii: lengths("radii"),
    sizes: lengths("sizes"),
    fontSizes: numbers(fontSizes, toNumber),
    textStyles: Object.fromEntries(
      sorted(flatten(textStyles as Node)).map(([k, v]) => [
        k,
        nativeTextStyle(v as TextStyleValue),
      ]),
    ),
    durations: numbers(durations, (v) => {
      const m = /^(\d+)ms$/.exec(v);
      if (!m) {
        throw new Error(`Expected a duration in ms: ${v}`);
      }
      return Number(m[1]);
    }),
    easings: Object.fromEntries(sorted(flatten(easings)).map(([k, v]) => [k, toBezier(String(v))])),
    zIndex: numbers(zIndex, Number),
    breakpoints: Object.fromEntries(
      sorted([
        ...Object.entries(pandaBreakpoints).map(([k, v]): [string, number] => [k, toNumber(v)]),
        ["nav", toNumber(NAV_BREAKPOINT)],
      ]),
    ),
  };
}

// --- serialisation: emits what Oxfmt would, so the committed file passes `vp check` ------------

const IDENT = /^[A-Za-z_$][\w$]*$/;
const LINE_WIDTH = 100;

const isPlainObject = (v: unknown): v is Node =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function inlineObject(value: Node): string {
  const parts = Object.entries(value).map(
    ([k, v]) => `${IDENT.test(k) ? k : JSON.stringify(k)}: ${literal(v, "")}`,
  );
  return `{ ${parts.join(", ")} }`;
}

function literal(value: unknown, indent: string): string {
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    // As the linter writes numbers (unicorn/numeric-separators-style): 16_000, not 16000.
    return Number.isInteger(value) && Math.abs(value) >= 10_000
      ? String(value).replaceAll(/\B(?=(\d{3})+$)/g, "_")
      : String(value);
  }
  const inner = `${indent}  `;
  // An array of objects breaks one element a line, each object on one line, as the formatter prints it.
  if (Array.isArray(value) && value.length > 0 && value.every(isPlainObject)) {
    return `[\n${value.map((v) => `${inner}${inlineObject(v)},`).join("\n")}\n${indent}]`;
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => literal(v, indent)).join(", ")}]`;
  }
  const entries = Object.entries(value as Node);
  if (entries.length === 0) {
    return "{}";
  }
  const lines = entries.map(([k, v]) => {
    const key = IDENT.test(k) ? k : JSON.stringify(k);
    const line = `${inner}${key}: ${literal(v, inner)},`;
    // A string too long for one line moves under its key, as Oxfmt prints it (never for keys
    // shorter than indent width + 3, Prettier's "short key" rule that Oxfmt follows).
    return line.length > LINE_WIDTH && typeof v === "string" && key.length >= 5
      ? `${inner}${key}:\n${inner}  ${literal(v, inner)},`
      : line;
  });
  return `{\n${lines.join("\n")}\n${indent}}`;
}

function union(name: string, keys: Array<string>): string {
  const oneLine = `export type ${name} = ${keys.map((k) => JSON.stringify(k)).join(" | ")};`;
  if (oneLine.length <= LINE_WIDTH) {
    return oneLine;
  }
  return `export type ${name} =${keys.map((k) => `\n  | ${JSON.stringify(k)}`).join("")};`;
}

export function renderNativeTokens(): string {
  const theme = buildTheme();
  const shadowKeys = Object.keys(theme.light.shadows);
  const gradientKeys = Object.keys(theme.light.gradients);
  const sections = [
    `/**\n * Flump native theme: generated, do not edit.\n *\n * Source: packages/tokens/src (the same tokens the Panda preset reads).\n * Regenerate: bun run --cwd packages/tokens generate:tokens\n * Rules: docs/ux/CROSS-PLATFORM.md section 2. Comfortable density only.\n */`,
    union("ColorKey", colorKeys),
    union("ShadowKey", shadowKeys),
    union("GradientKey", gradientKeys),
    `/** A colour stop: where it sits along the gradient (0 to 1) and its colour, hex or rgba. */\nexport interface NativeGradientStop {\n  readonly offset: number;\n  readonly color: string;\n}`,
    `/**\n * A material gradient as a native gradient draws it. Linear: the CSS angle in degrees (180 runs top\n * to bottom). Radial: a circle's centre and radius in fractions of the (square) box.\n */\nexport type NativeGradient =\n  | {\n      readonly type: "linear";\n      readonly angle: number;\n      readonly stops: ReadonlyArray<NativeGradientStop>;\n    }\n  | {\n      readonly type: "radial";\n      readonly cx: number;\n      readonly cy: number;\n      readonly r: number;\n      readonly stops: ReadonlyArray<NativeGradientStop>;\n    };`,
    `export interface NativeTheme {\n  readonly colors: Readonly<Record<ColorKey, string>>;\n  readonly shadows: Readonly<Record<ShadowKey, string>>;\n  readonly gradients: Readonly<Record<GradientKey, NativeGradient>>;\n}`,
    `export const light: NativeTheme = ${literal(theme.light, "")};`,
    `export const dark: NativeTheme = ${literal(theme.dark, "")};`,
    ...(
      [
        ["spacing", theme.spacing],
        ["radii", theme.radii],
        ["sizes", theme.sizes],
        ["fontSizes", theme.fontSizes],
        ["textStyles", theme.textStyles],
        ["durations", theme.durations],
        ["easings", theme.easings],
        ["zIndex", theme.zIndex],
        ["breakpoints", theme.breakpoints],
      ] as const
    ).map(([name, value]) => `export const ${name} = ${literal(value, "")} as const;`),
  ];
  return `${sections.join("\n\n")}\n`;
}

/** The colours people can pick, as what each one changes in `light` and `dark`. */
export function renderNativeAppColours(): string {
  const sets = Object.fromEntries(
    appColourNames.map((name) => {
      const tokens = appColourTokens(name);
      return [
        name,
        { light: pickedSet("light", tokens.light), dark: pickedSet("dark", tokens.dark) },
      ];
    }),
  );
  return `${[
    `/**\n * The app colours people can pick, for the phone: generated, do not edit.\n *\n * Source: packages/tokens/src/appColours.ts.\n * Regenerate: bun run --cwd packages/tokens generate:tokens\n */`,
    `import type { AppColourName } from "./appColours.js";\nimport type { NativeTheme } from "./native.generated.js";`,
    `/** What a colour changes in one theme; everything else stays as mint has it. */\nexport type NativeAppColour = {\n  readonly [Part in keyof NativeTheme]: Partial<NativeTheme[Part]>;\n};`,
    `export const nativeAppColours: Readonly<\n  Record<AppColourName, { readonly light: NativeAppColour; readonly dark: NativeAppColour }>\n> = ${literal(sets, "")};`,
  ].join("\n\n")}\n`;
}
