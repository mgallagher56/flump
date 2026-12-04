/**
 * The stamp glyph pipeline (W6, G16; docs/design/app-redesign/PRODUCTION-PLAN.md). One source file
 * per glyph, `packages/icons/svg/<kebab lucide name>.svg`, is the only place its artwork lives. This
 * writes two checked-in modules from them:
 *
 *   packages/icons/src/web.generated.ts     one React component per glyph, named as the lucide
 *                                            component it replaces, plus lucide's alias names
 *   packages/icons/src/native.generated.ts  plain path data per glyph, for react-native-svg
 *
 *   bun scripts/generate-icons.ts           writes both modules
 *   bun scripts/generate-icons.ts --check   exits 1 if regenerating would change either (check:laws)
 *
 * A source file is a plain SVG that previews as the line form. Its root carries the metadata
 * (`data-lucide`, the component name; `data-aliases`, lucide's other names for it, space separated;
 * label, group and tone for the stamp sheet), and each `<path>` one part: `data-role` (body, stem,
 * detail, hole or slash; packages/icons/src/forms.ts says how each draws) and, for a stem or a
 * detail, `data-w`, its solid-form weight.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROLES = ["body", "stem", "detail", "hole", "slash"] as const;
type Role = (typeof ROLES)[number];

export interface IconPart {
  readonly role: Role;
  readonly d: string;
  readonly w?: number;
}

export interface IconSource {
  /** The file name without `.svg`: lucide's kebab name, the native key. */
  readonly kebab: string;
  /** The lucide component it replaces. */
  readonly lucide: string;
  readonly aliases: ReadonlyArray<string>;
  readonly parts: ReadonlyArray<IconPart>;
}

export const ICONS_DIR = resolve(import.meta.dir, "../packages/icons");
const WEB_FILE = "src/web.generated.ts";
const NATIVE_FILE = "src/native.generated.ts";

const ROOT_ATTRS = new Set([
  "xmlns",
  "viewBox",
  "width",
  "height",
  "fill",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "data-lucide",
  "data-aliases",
  "data-label",
  "data-group",
  "data-tone",
  "data-status",
  "data-unlabelled",
  "data-simplified",
]);
const PATH_ATTRS = new Set(["data-role", "data-w", "d"]);
const isRole = (value: string | undefined): value is Role => ROLES.some((role) => role === value);
const IDENT = /^[A-Z][A-Za-z0-9]*$/;
const KEBAB = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz0-9 .,-]+$/;

function attributes(tag: string, file: string): Map<string, string> {
  const attrs = new Map<string, string>();
  const rest = tag.replaceAll(/([a-zA-Z:-]+)="([^"]*)"/g, (_, name: string, value: string) => {
    if (attrs.has(name)) {
      throw new Error(`${file}: attribute ${name} given twice`);
    }
    attrs.set(name, value);
    return "";
  });
  if (rest.trim() !== "") {
    throw new Error(`${file}: cannot read "${rest.trim()}"`);
  }
  return attrs;
}

/** Reads one source file. Throws on anything the pipeline does not know, so nothing is dropped. */
export function parseIcon(file: string, svg: string): IconSource {
  const kebab = file.replace(/\.svg$/, "");
  if (!KEBAB.test(kebab)) {
    throw new Error(`${file}: the file name must be a kebab-case lucide name`);
  }
  const match = /^\s*<svg\s([^>]*)>([\s\S]*)<\/svg>\s*$/.exec(svg);
  if (!match) {
    throw new Error(`${file}: expected one <svg> element`);
  }
  const root = attributes(match[1] ?? "", file);
  for (const name of root.keys()) {
    if (!ROOT_ATTRS.has(name)) {
      throw new Error(`${file}: unknown <svg> attribute ${name}`);
    }
  }
  if (root.get("viewBox") !== "0 0 24 24") {
    throw new Error(`${file}: viewBox must be 0 0 24 24`);
  }
  const lucide = root.get("data-lucide") ?? "";
  if (!IDENT.test(lucide)) {
    throw new Error(`${file}: data-lucide must be a component name`);
  }
  const aliases = (root.get("data-aliases") ?? "").split(" ").filter(Boolean);
  for (const alias of aliases) {
    if (!IDENT.test(alias)) {
      throw new Error(`${file}: alias ${alias} is not a component name`);
    }
  }

  const parts: Array<IconPart> = [];
  const rest = (match[2] ?? "").replaceAll(/<path\s([^>]*?)\/>/g, (_, tag: string) => {
    const attrs = attributes(tag, file);
    for (const name of attrs.keys()) {
      if (!PATH_ATTRS.has(name)) {
        throw new Error(`${file}: unknown <path> attribute ${name}`);
      }
    }
    const role = attrs.get("data-role");
    if (!isRole(role)) {
      throw new Error(`${file}: unknown data-role ${role}`);
    }
    const d = attrs.get("d") ?? "";
    if (!PATH_DATA.test(d)) {
      throw new Error(`${file}: path data "${d}" has unknown commands`);
    }
    const weight = attrs.get("data-w");
    if (weight === undefined) {
      parts.push({ role, d });
    } else {
      const w = Number(weight);
      if (!(w > 0) || (role !== "stem" && role !== "detail")) {
        throw new Error(
          `${file}: data-w="${weight}" is for a stem or a detail, as a positive number`,
        );
      }
      parts.push({ role, d, w });
    }
    return "";
  });
  if (rest.trim() !== "") {
    throw new Error(`${file}: only <path> parts are allowed`);
  }
  if (parts.length === 0) {
    throw new Error(`${file}: no parts`);
  }
  return { kebab, lucide, aliases, parts };
}

export function readIcons(dir = ICONS_DIR): Array<IconSource> {
  const svgDir = join(dir, "svg");
  const icons = readdirSync(svgDir)
    .filter((f) => f.endsWith(".svg"))
    .sort()
    .map((f) => parseIcon(f, readFileSync(join(svgDir, f), "utf8")));
  const names = new Map<string, string>();
  for (const icon of icons) {
    for (const name of [icon.lucide, ...icon.aliases]) {
      const other = names.get(name);
      if (other) {
        throw new Error(`${name} is claimed by both ${other}.svg and ${icon.kebab}.svg`);
      }
      names.set(name, icon.kebab);
    }
  }
  return icons;
}

/** lucide's own class names: `lucide-<kebab>` for the name and each alias. */
const kebabOf = (name: string) =>
  name
    .replaceAll(/([a-z])([A-Z0-9])/g, "$1-$2")
    .replaceAll(/([0-9])([A-Z])/g, "$1-$2")
    .toLowerCase();
const camelOf = (kebab: string) =>
  kebab.replaceAll(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const str = (s: string) => JSON.stringify(s);

const HEADER = (what: string) =>
  `// Generated by scripts/generate-icons.ts from packages/icons/svg: ${what}.\n` +
  "// Do not edit. Change the SVG source and run `bun scripts/generate-icons.ts`.\n";

export function renderWeb(icons: ReadonlyArray<IconSource>): string {
  const glyphs = icons.map((icon) => {
    const classes = [icon.kebab, ...icon.aliases.map(kebabOf)].map((c) => `lucide-${c}`).join(" ");
    const parts = icon.parts.map(
      (p) => `[${str(p.role)}, ${str(p.d)}${p.w === undefined ? "" : `, ${p.w}`}],`,
    );
    return (
      `export const ${icon.lucide} = /* @__PURE__ */ createGlyph({\n` +
      `name: ${str(icon.lucide)},\nclasses: ${str(classes)},\nparts: [\n${parts.join("\n")}\n],\n});\n`
    );
  });
  const aliases = icons.flatMap((icon) => icon.aliases.map((a) => `${icon.lucide} as ${a},`));
  const names = icons
    .flatMap((icon) => [`${icon.lucide},`, ...icon.aliases.map((a) => `${a}: ${icon.lucide},`)])
    .sort();
  return [
    HEADER("one component per glyph, named as the lucide glyph it replaces"),
    `import { createGlyph } from "./Glyph.js";\n\n`,
    `export type { GlyphComponent, GlyphPart, GlyphProps, IconComponent } from "./Glyph.js";\n\n`,
    glyphs.join("\n"),
    `\n// lucide's other names for the same glyphs.\nexport {\n${aliases.join("\n")}\n};\n`,
    "\n/** Every glyph under each of its names, for the stamp sheet and the tests. Importing this\n",
    " * pulls in every glyph: a call site imports its glyphs one by one. */\n",
    `export const webGlyphs = {\n${names.join("\n")}\n} as const;\n`,
  ].join("");
}

export function renderNative(icons: ReadonlyArray<IconSource>): string {
  const glyphs = icons.map((icon) => {
    const parts = icon.parts.map(
      (p) => `{ role: ${str(p.role)}, d: ${str(p.d)}${p.w === undefined ? "" : `, w: ${p.w}`} },`,
    );
    return (
      `export const ${camelOf(icon.kebab)}: NativeGlyph = {\n` +
      `lucide: ${str(icon.lucide)},\nparts: [\n${parts.join("\n")}\n],\n};\n`
    );
  });
  const index = icons.map((icon) =>
    icon.kebab === camelOf(icon.kebab)
      ? `${icon.kebab},`
      : `${str(icon.kebab)}: ${camelOf(icon.kebab)},`,
  );
  return [
    HEADER("path data per glyph for react-native-svg; forms.ts says how each role draws"),
    `\nexport type NativeGlyphRole = ${ROLES.map(str).join(" | ")};\n\n`,
    `export interface NativeGlyphPart {\nreadonly role: NativeGlyphRole;\nreadonly d: string;\n`,
    `/** Solid-form weight of a stem or a detail. */\nreadonly w?: number;\n}\n\n`,
    `export interface NativeGlyph {\n/** The lucide glyph it replaces. */\nreadonly lucide: string;\n`,
    `readonly parts: ReadonlyArray<NativeGlyphPart>;\n}\n\n`,
    glyphs.join("\n"),
    `\n/** Every glyph by its kebab name (the source file name). */\n`,
    `export const nativeGlyphs = {\n${index.join("\n")}\n} as const satisfies Record<string, NativeGlyph>;\n\n`,
    `export type NativeGlyphName = keyof typeof nativeGlyphs;\n`,
  ].join("");
}

/** Formats with the repo's formatter, as `bun run lint` checks it, so the output is stable. */
function format(source: string, file: string): string {
  const vp = resolve(import.meta.dir, "../node_modules/.bin/vp");
  const run = spawnSync(vp, ["fmt", `--stdin-filepath=${file}`], {
    input: source,
    encoding: "utf8",
    cwd: resolve(import.meta.dir, ".."),
  });
  if (run.status !== 0) {
    throw new Error(`vp fmt failed on ${file}: ${run.stderr || run.error}`);
  }
  return run.stdout;
}

/** The two modules as they should be, keyed by their path under `dir`. */
export function renderIconModules(dir = ICONS_DIR) {
  const icons = readIcons(dir);
  return {
    [WEB_FILE]: format(renderWeb(icons), join(ICONS_DIR, WEB_FILE)),
    [NATIVE_FILE]: format(renderNative(icons), join(ICONS_DIR, NATIVE_FILE)),
  };
}

/** The modules under `dir` that differ from what regenerating writes. */
export function staleIconModules(dir = ICONS_DIR): Array<string> {
  return Object.entries(renderIconModules(dir))
    .filter(([file, content]) => {
      try {
        return readFileSync(join(dir, file), "utf8") !== content;
      } catch {
        return true;
      }
    })
    .map(([file]) => file);
}

if (import.meta.main) {
  if (process.argv.includes("--check")) {
    const stale = staleIconModules();
    if (stale.length > 0) {
      console.error(
        `generate-icons: ${stale.join(", ")} out of step with packages/icons/svg (run: bun scripts/generate-icons.ts)`,
      );
      process.exit(1);
    }
    console.log("generate-icons: OK (the generated web and native modules match the SVG sources)");
  } else {
    for (const [file, content] of Object.entries(renderIconModules())) {
      writeFileSync(join(ICONS_DIR, file), content);
      console.log(`generate-icons: wrote packages/icons/${file}`);
    }
  }
}
