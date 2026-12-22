import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import {
  BUSINESS_DETAILS,
  isPublicLaunch,
  placeholderFields,
} from "../../packages/business-details/src/index";
import type { BusinessDetails, PlaceholderField } from "../../packages/business-details/src/index";

export interface PlaceholderPattern {
  id: string;
  regex: RegExp;
}

/**
 * What must not reach a launch build (E24-T1). Case-sensitive on purpose: the project
 * placeholders are all upper case. The pound sign appears literally and as a JS escape
 * because a minifier may rewrite it.
 */
const BASE_PATTERNS: Array<PlaceholderPattern> = [
  { id: "PLACEHOLDER", regex: /PLACEHOLDER/ },
  { id: "example.invalid", regex: /example\.invalid/ },
  { id: "£X/£Y price", regex: /£[XY]\b/ },
  { id: String.raw`\u00a3X/\u00a3Y price`, regex: /\\u00a3[XY]\b/i },
  { id: "unowned domain flump.app", regex: /(?<![\w.-])flump\.app/ },
  { id: "unowned domain flump.co.uk", regex: /(?<![\w.-])flump\.co\.uk/ },
];

const escapeRegex = (text: string): string =>
  text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

/**
 * Patterns for the business-details values that are still placeholders (packages/business-details).
 * Only distinctive text is scanned: a bare value such as the all-zero company number or a stand-in
 * price figure ("£4.99") would match unrelated bundle content, and the config-level check
 * (placeholderConfigFields) covers it anyway.
 */
export function businessDetailPatterns(
  details: BusinessDetails = BUSINESS_DETAILS,
): Array<PlaceholderPattern> {
  return placeholderFields(details).flatMap((field) =>
    field.strings
      .filter((text) => /[A-Za-z]{3}/.test(text) && text.length >= 9)
      .map((text) => ({
        id: `business detail: ${field.key}`,
        regex: new RegExp(escapeRegex(text)),
      })),
  );
}

/** Placeholder fields in the config itself. Empty means the config is launch-ready. */
export function placeholderConfigFields(
  details: BusinessDetails = BUSINESS_DETAILS,
): Array<PlaceholderField> {
  return placeholderFields(details);
}

/** The guard is active for a public launch (ALLOW_INDEXING or FLUMP_LAUNCH exactly "true"). */
export const isLaunchGuardActive = isPublicLaunch;

/** Every pattern a launch build is scanned for: the fixed ones, and any stand-in business detail. */
export function placeholderPatterns(
  details: BusinessDetails = BUSINESS_DETAILS,
): Array<PlaceholderPattern> {
  return [...BASE_PATTERNS, ...businessDetailPatterns(details)];
}

const PLACEHOLDER_PATTERNS = placeholderPatterns();

export interface AllowEntry {
  /** Matched against the scanned file path. */
  file: RegExp;
  /** PlaceholderPattern id. */
  pattern: string;
  /** Why this is a false positive. Required. */
  reason: string;
}

/**
 * Allow-list by file and pattern only, each with a reason. Font binaries are handled by
 * SKIP_FILE instead.
 */
const ALLOW_LIST: Array<AllowEntry> = [
  {
    file: /(?:^|\/)build\/(?:client|server)\/stats\.html$/,
    pattern: "PLACEHOLDER",
    reason:
      'Bundle-visualizer report (not app copy) that quotes a dependency\'s `const PLACEHOLDER = "*/**/file.js"` glob constant.',
  },
];

export interface PlaceholderHit {
  file: string;
  pattern: string;
  line: number;
  excerpt: string;
}

export function scanText(
  file: string,
  text: string,
  allow: Array<AllowEntry> = ALLOW_LIST,
  patterns: Array<PlaceholderPattern> = PLACEHOLDER_PATTERNS,
): Array<PlaceholderHit> {
  const hits: Array<PlaceholderHit> = [];
  for (const { id, regex } of patterns) {
    // nosemgrep: ajinabraham.njsscan.dos.regex_dos.regex_dos -- build script over repo files; constant pattern, linear
    if (allow.some((a) => a.pattern === id && a.file.test(file))) {
      continue;
    }
    const m = regex.exec(text);
    if (!m) {
      continue;
    }
    const line = text.slice(0, m.index).split("\n").length;
    const start = Math.max(0, m.index - 30);
    hits.push({
      file,
      pattern: id,
      line,
      excerpt: text
        .slice(start, m.index + m[0].length + 30)
        .replaceAll(/\s+/g, " ")
        .trim(),
    });
  }
  return hits;
}

/**
 * Source maps, plus binary assets: a font or image can contain "£Y" by chance (the Inter
 * woff2 does), and binaries cannot carry copy.
 */
const SKIP_FILE = /\.(?:map|woff2?|ttf|otf|eot|png|jpe?g|gif|webp|avif|ico|mp4|webm|pdf)$/i;

export function collectBuildFiles(dir: string): Array<string> {
  const out: Array<string> = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) {
        walk(full);
      } else if (!SKIP_FILE.test(name)) {
        out.push(full);
      }
    }
  };
  walk(dir);
  return out.sort();
}

/** Scans every non-.map file under each directory. Throws if a directory is missing. */
export function scanDirectories(
  dirs: Array<string>,
  allow: Array<AllowEntry> = ALLOW_LIST,
): Array<PlaceholderHit> {
  const hits: Array<PlaceholderHit> = [];
  for (const dir of dirs) {
    for (const file of collectBuildFiles(dir)) {
      const rel = relative(process.cwd(), file).split("\\").join("/");
      hits.push(...scanText(rel, readFileSync(file, "utf8"), allow));
    }
  }
  return hits;
}

/** What the guard prints when it blocks a launch. Empty means the launch may go ahead. */
export function launchFailures(
  hits: Array<PlaceholderHit>,
  unset: Array<PlaceholderField>,
): Array<string> {
  const lines: Array<string> = [];
  if (hits.length > 0) {
    lines.push(
      `Launch placeholder guard FAILED: ${hits.length} hit(s) in the build output.`,
      ...hits.map((h) => `  ${h.file}:${h.line} [${h.pattern}] ...${h.excerpt}...`),
    );
  }
  if (unset.length > 0) {
    lines.push(
      `Launch placeholder guard FAILED: ${unset.length} business detail(s) are still placeholders: ${unset
        .map((f) => f.key)
        .join(
          ", ",
        )}. Edit packages/business-details/src/index.ts (docs/runbooks/business-details.md).`,
    );
  }
  return lines;
}
