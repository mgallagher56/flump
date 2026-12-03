import { existsSync, readFileSync } from "node:fs";

/**
 * A per-file count baseline: a JSON object of numbers, keyed by file. An absent file is an empty
 * baseline. Any other shape throws, so a broken baseline fails its check instead of passing it.
 */
export function readCountBaseline(path: string): Record<string, number> {
  if (!existsSync(path)) {
    return {};
  }
  return parseCountBaseline(readFileSync(path, "utf8"), path);
}

/** The counts in a baseline file's text; `path` names the file in the error. */
export function parseCountBaseline(text: string, path: string): Record<string, number> {
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${path} is not a JSON object of counts`);
  }
  const counts: Array<[string, number]> = [];
  for (const [file, count] of Object.entries(parsed)) {
    if (typeof count !== "number") {
      throw new Error(`${path}: the count for ${file} is not a number`);
    }
    counts.push([file, count]);
  }
  return Object.fromEntries(counts);
}
