/**
 * @jest-environment node
 */
/**
 * Keeps Maestro flows portable between Android and iOS (E12 S18 ruling 12):
 * - keyboard dismissal goes through `subflows/hide-keyboard.yaml`, so a per-platform fix lands once,
 * - native alert taps go through `subflows/confirm-alert.yaml` (iOS has no `android:id/button*`),
 * - going back goes through `subflows/go-back.yaml`, and closing the share sheet through
 *   `subflows/close-share-sheet.yaml` (Maestro's `back` is Android only),
 *   and every call passes BUTTON "positive" or "negative", a non-empty LABEL and a TITLE ending in an
 *   escaped question mark (the alert's title, which iOS anchors the tap to),
 * - the four subflows branch on `platform: iOS` and `platform: Android`,
 * - a `scrollUntilVisible` straight before a `tapOn` sets `centerElement: true` when it scrolls UP
 *   or to a control on a tab screen (the More list, Accounts, Budget, Pay). iOS gives Maestro a
 *   view's whole frame, not the part its scroll view shows (Android clips it), so a scroll could
 *   stop with the control under the page header (scrolling up) or the tab bar (scrolling down),
 *   counted as on screen, and the tap land on them: account-edit and calculators opened Budget,
 *   pension tapped the header, 10 December 2026. Centring takes it clear of both. A control that
 *   ends its page cannot reach the middle, and Maestro stops trying only after five swipes
 *   (onboarding's Finish ran out of time so): on a tab screen such a control is reached with a
 *   plain scroll and one `scroll` more, to the page's end above the bar, which this rule allows,
 *   and scrolls down on pages without the bar stay uncentred.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const e2e = __dirname;

interface YamlEntry {
  relPath: string;
  content: string;
}

function listYaml(dir: "flows" | "subflows"): Array<YamlEntry> {
  const fullDir = join(e2e, dir);
  return readdirSync(fullDir)
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .map((f) => ({
      relPath: `${dir}/${f}`,
      content: readFileSync(join(fullDir, f), "utf8"),
    }));
}

const allYaml = [...listYaml("flows"), ...listYaml("subflows")];

interface ConfirmAlertCall {
  relPath: string;
  line: number;
  env: Record<string, string>;
}

/** Whether a line is `file:` naming confirm-alert.yaml, quoted or not (string checks, no regex). */
function isConfirmAlertFile(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed.startsWith("file:")) {
    return false;
  }
  const value = trimmed.slice("file:".length).trim().replaceAll('"', "").replaceAll("'", "");
  return ["confirm-alert.yaml", "./confirm-alert.yaml", "../subflows/confirm-alert.yaml"].includes(
    value,
  );
}

/**
 * Finds each `runFlow` whose `file:` is confirm-alert.yaml and reads its `env:` block, which is
 * the more-indented lines after `env:` up to the next line at or below the `env:` indent.
 */
function confirmAlertCalls(entry: YamlEntry): Array<ConfirmAlertCall> {
  const lines = entry.content.split("\n");
  const calls: Array<ConfirmAlertCall> = [];
  lines.forEach((text, index) => {
    if (!isConfirmAlertFile(text)) {
      return;
    }
    const fileIndent = text.search(/\S/);
    const env: Record<string, string> = {};
    for (let i = index + 1; i < lines.length; i += 1) {
      const next = lines[i] ?? "";
      if (next.trim() === "" || next.trim().startsWith("#")) {
        continue;
      }
      const indent = next.search(/\S/);
      if (indent < fileIndent) {
        break;
      }
      if (indent === fileIndent && /^\s*env:\s*$/.test(next)) {
        for (let j = i + 1; j < lines.length; j += 1) {
          const pair = lines[j] ?? "";
          if (pair.trim() === "" || pair.trim().startsWith("#")) {
            continue;
          }
          if (pair.search(/\S/) <= indent) {
            break;
          }
          const match = /^\s*([A-Z_]+):\s*(.*?)\s*$/.exec(pair);
          if (match?.[1] !== undefined) {
            env[match[1]] = (match[2] ?? "").replace(/^(["'])(.*)\1$/, "$2");
          }
        }
        break;
      }
    }
    calls.push({ relPath: entry.relPath, line: index + 1, env });
  });
  return calls;
}

const alertCalls = allYaml.flatMap(confirmAlertCalls);

interface ScrollThenTap {
  relPath: string;
  line: number;
  block: string;
}

/** Test ids of controls on the tab screens, the ones with the tab bar below them. */
const TAB_SCREEN_ID =
  /^\s+id:\s*"(more-row-|more-sign-out|accounts-|budget-categories-|breathing-room-|runway-|pay-(edit|hero|what-if|rise-amount))/m;

/** A scroll up, whose target arrives from under the page header. */
const SCROLLS_UP = /^\s+direction:\s*UP\s*$/m;

/**
 * Each `- scrollUntilVisible` up, or to a tab screen's control, whose next command at the same
 * list indent is a `- tapOn`, with the scroll's own lines (up to that next command).
 */
function scrollsThenTaps(entry: YamlEntry): Array<ScrollThenTap> {
  const lines = entry.content.split("\n");
  const starts = lines.flatMap((text, index) => {
    const match = /^(\s*)-\s+(\w+)/.exec(text);
    return match?.[1] !== undefined && match[2] !== undefined
      ? [{ index, indent: match[1].length, name: match[2] }]
      : [];
  });
  return starts.flatMap((start, n) => {
    if (start.name !== "scrollUntilVisible") {
      return [];
    }
    const next = starts.slice(n + 1).find((later) => later.indent <= start.indent);
    if (next?.indent !== start.indent || next.name !== "tapOn") {
      return [];
    }
    const block = lines.slice(start.index, next.index).join("\n");
    return TAB_SCREEN_ID.test(block) || SCROLLS_UP.test(block)
      ? [{ relPath: entry.relPath, line: start.index + 1, block }]
      : [];
  });
}

const scrollTaps = allYaml.flatMap(scrollsThenTaps);

describe("iOS-portable Maestro flows", () => {
  it.each(
    allYaml.flatMap((entry) =>
      entry.relPath === "subflows/hide-keyboard.yaml" ? [] : [[entry.relPath, entry.content]],
    ),
  )("%s has no bare hideKeyboard command", (_relPath, content) => {
    expect(content).not.toMatch(/^\s*-\s*hideKeyboard\b/m);
  });

  it.each(
    allYaml.flatMap((entry) =>
      entry.relPath === "subflows/confirm-alert.yaml" ? [] : [[entry.relPath, entry.content]],
    ),
  )("%s has no android:id/button reference", (_relPath, content) => {
    expect(content).not.toContain("android:id/button");
  });

  it.each(
    allYaml.flatMap((entry) =>
      ["subflows/go-back.yaml", "subflows/close-share-sheet.yaml"].includes(entry.relPath)
        ? []
        : [[entry.relPath, entry.content]],
    ),
  )("%s has no bare back command", (_relPath, content) => {
    expect(content).not.toMatch(/^\s*-\s*back\b\s*(:.*)?(#.*)?$/m);
  });

  it.each(["hide-keyboard", "confirm-alert", "go-back", "close-share-sheet"])(
    "subflows/%s.yaml has Android and iOS branches",
    (name) => {
      const path = join(e2e, `subflows/${name}.yaml`);
      expect(existsSync(path)).toBe(true);
      const content = readFileSync(path, "utf8");
      expect(content).toMatch(/platform:\s*Android\b/);
      expect(content).toMatch(/platform:\s*iOS\b/);
    },
  );

  it("finds the scrolls straight before a tap that must centre", () => {
    expect(scrollTaps.length).toBeGreaterThan(0);
  });

  it.each(scrollTaps.map((scroll) => [`${scroll.relPath}:${scroll.line}`, scroll.block]))(
    "%s centres what it scrolls to before the tap",
    (_where, block) => {
      expect(block).toMatch(/^\s+centerElement:\s*true\s*$/m);
    },
  );

  it("finds the confirm-alert.yaml calls", () => {
    expect(alertCalls.length).toBeGreaterThan(0);
  });

  it.each(alertCalls.map((call) => [`${call.relPath}:${call.line}`, call.env]))(
    "%s passes BUTTON positive or negative, a non-empty LABEL and the alert's TITLE",
    (_where, env) => {
      expect(["positive", "negative"]).toContain(env.BUTTON);
      expect(env.LABEL ?? "").not.toBe("");
      // Every ConfirmDialog title is a question; an unescaped `?` would make the regex optional.
      expect(env.TITLE ?? "").toMatch(/^\S.*\\\\\?$/);
    },
  );
});
