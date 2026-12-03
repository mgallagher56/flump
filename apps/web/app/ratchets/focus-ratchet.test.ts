// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vite-plus/test";

// Every `outline: "none"` in a Panda css() block must come with an explicit focus style within
// WINDOW lines (the unlayered focus rule in index.css is only a safety net). Dialog and modal
// containers that take programmatic focus are allowlisted by file; they opt out of the safety net
// with `data-focus-managed`.
const ALLOWLIST: ReadonlySet<string> = new Set([
  "features/tax/components/CopyTaxYearModal/CopyTaxYearModal.tsx",
  "features/feedback/components/ConfirmDialog/ConfirmDialog.styles.ts",
]);

const APP_DIR = path.resolve(__dirname, "..");
const WINDOW = 25;
const OUTLINE_NONE = /outline:\s*["'`](none|0)["'`]/;
const FOCUS_STYLE = /_focus|_focusVisible|&:focus|:focus-visible|focus-within|_focusWithin/;

const walk = (dir: string, files: Array<string> = []): Array<string> => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") {
        walk(full, files);
      }
    } else if (/\.tsx?$/.test(full) && !/\.(test|stories)\.tsx?$/.test(full)) {
      files.push(full);
    }
  }
  return files;
};

const findViolations = (file: string): Array<string> => {
  const lines = fs.readFileSync(file, "utf8").split("\n");
  const found: Array<string> = [];
  lines.forEach((line, i) => {
    // nosemgrep: ajinabraham.njsscan.dos.regex_dos.regex_dos -- test-time scan of repo source; pattern linear, not user input
    if (!OUTLINE_NONE.test(line)) {
      return;
    }
    const nearby = lines.slice(Math.max(0, i - WINDOW), i + WINDOW + 1).join("\n");
    if (!FOCUS_STYLE.test(nearby)) {
      found.push(`${path.relative(APP_DIR, file)}:${i + 1}`);
    }
  });
  return found;
};

describe("focus ratchet", () => {
  test("outline: none always has an explicit focus style nearby", () => {
    const violations = walk(APP_DIR)
      .filter((f) => !ALLOWLIST.has(path.relative(APP_DIR, f)))
      .flatMap(findViolations);
    expect(violations).toEqual([]);
  });
});
