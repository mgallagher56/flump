// G16 (W6; docs/design/app-redesign/PRODUCTION-PLAN.md): after the stamp glyphs moved to
// @flump/icons, apps/web and packages/ui import from lucide-react only the direction glyphs the
// approved set leaves to the library.

/** The direction glyphs: chevrons, arrows, close, tick, external link and minus. */
export const DIRECTION_GLYPHS = [
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "Check",
  "ChevronDown",
  "ChevronLeft",
  "ChevronRight",
  "ChevronUp",
  "ExternalLink",
  "Minus",
  "X",
] as const;

/** A direction glyph under any of lucide's names for it (`ChevronDown`, `ChevronDownIcon`, `LucideChevronDown`). */
const ALLOWED = new Set(DIRECTION_GLYPHS.flatMap((name) => [name, `${name}Icon`, `Lucide${name}`]));

const FROM = String.raw`\s*from\s*["']lucide-react(?:\/[\w./-]*)?["']`;
const NAMED = new RegExp(String.raw`\b(?:import|export)\s+(?:type\s+)?\{([^}]*)\}${FROM}`, "g");
const WHOLE = new RegExp(
  String.raw`\b(?:import|export)\s+(?:type\s+)?(\*\s*as\s+\w+|\*|\w+(?:\s*,\s*\{[^}]*\})?)${FROM}`,
  "g",
);
const DYNAMIC = /\b(?:import|require)\(\s*["']lucide-react(?:\/[\w./-]*)?["']\s*\)/g;
const BARE = /\bimport\s*["']lucide-react(?:\/[\w./-]*)?["']/g;

/**
 * What a source imports from lucide-react that is not a direction glyph: each disallowed name, or
 * `* as name`, a default import, a dynamic import or a bare import, which can reach any glyph.
 */
export function lucideImportViolations(source: string): Array<string> {
  // Strip comments so a mention in prose does not count.
  const code = source.replaceAll(/\/\*[\s\S]*?\*\//g, "").replaceAll(/(^|[^:])\/\/.*$/gm, "$1");
  const out: Array<string> = [];
  for (const [, body] of code.matchAll(NAMED)) {
    for (const spec of (body ?? "").split(",")) {
      const name = spec
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/)[0];
      if (name && !ALLOWED.has(name)) {
        out.push(name);
      }
    }
  }
  for (const [, what] of code.matchAll(WHOLE)) {
    out.push((what ?? "").replaceAll(/\s+/g, " "));
  }
  for (const [what] of [...code.matchAll(DYNAMIC), ...code.matchAll(BARE)]) {
    out.push(what);
  }
  return out;
}
