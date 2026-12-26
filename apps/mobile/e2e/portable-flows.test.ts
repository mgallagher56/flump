/**
 * @jest-environment node
 */
/**
 * Keeps Maestro flows portable between Android and iOS (E12 S18 ruling 12):
 * - keyboard dismissal goes through `subflows/hide-keyboard.yaml`, so a per-platform fix lands once,
 * - confirmation taps go through `subflows/confirm-alert.yaml` (iOS has no `android:id/button*`),
 * - going back goes through `subflows/go-back.yaml`, and closing the share sheet through
 *   `subflows/close-share-sheet.yaml` (Maestro's `back` is Android only),
 *   and every call passes BUTTON "positive" or "negative", a non-empty LABEL and a TITLE ending in an
 *   escaped question mark (the alert's title, which iOS anchors the tap to),
 * - the four subflows branch on `platform: iOS` and `platform: Android`,
 * - a `scrollUntilVisible` straight before a `tapOn` sets `centerElement: true`, whatever its
 *   selector (id, text or a bare string). iOS gives Maestro a view's whole frame, not the part its
 *   scroll view shows (Android clips it), so a scroll could stop with the control under the page
 *   header (scrolling up) or the tab bar (scrolling down), counted as on screen, and the tap land on
 *   them: account-edit and calculators opened Budget, pension tapped the header, 10 December 2026.
 *   Centring takes it clear of the bar, and clear of the header too only at a slow swipe: Maestro
 *   (2.12.1, `UiElement.isElementNearScreenCenter`) counts a scroll down as centred once the
 *   control's middle is above the screen's middle plus a fifth, with no lower limit, and its swipe
 *   at the default speed 40 moves the page 470 to 510 points with the fling, enough to carry a
 *   control from just below that line to under the header (Pay's and Budget's what-if fields: the
 *   tap landed on the header and the figure was typed nowhere, 16 December 2026). So a centred
 *   scroll down also sets `speed` 10 or less: a drag of about 330 points with no fling, which
 *   leaves the control between the header and the bar. A control that ends its page cannot reach
 *   the middle, and Maestro stops trying only after five swipes (onboarding's Finish ran out of
 *   time so), so scrolls down on screens with no tab bar are exempt, each on `NO_TAB_BAR` with its
 *   reason; on a tab screen such a control is reached with a plain scroll and one `scroll` more, to
 *   the page's end above the bar, which is not a scroll straight before a tap.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const e2e = __dirname;

interface YamlEntry {
  relPath: string;
  content: string;
}

function listYaml(dir: "flows" | "flows-site" | "flows-tablet" | "subflows"): Array<YamlEntry> {
  const fullDir = join(e2e, dir);
  return readdirSync(fullDir)
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .map((f) => ({
      relPath: `${dir}/${f}`,
      content: readFileSync(join(fullDir, f), "utf8"),
    }));
}

const allYaml = [
  ...listYaml("flows"),
  ...listYaml("flows-site"),
  ...listYaml("flows-tablet"),
  ...listYaml("subflows"),
];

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
  /** What the scroll waits for: `id:<regex>`, `text:<regex>` (a bare string is text) or both. */
  target: string;
}

/**
 * Controls on the tab screens (Home, Accounts, Budget, Pay, Savings and More), which have the tab
 * bar below them. No exemption below may cover one, whatever flow it is in.
 */
const TAB_SCREEN_TARGET =
  /^(id:(home-|kpi-strip-|more-row-|more-sign-out|accounts-|budget-categories-|breathing-room-|runway-|pay-(edit|hero|what-if|change-)|savings-)|text:Sign out$)/;

/**
 * Scrolls down on screens with no tab bar, which stay uncentred (centring a control that ends its
 * page costs five swipes). Each matches `<flow> <target>`; the fixture's bar is the default
 * Accounts, Budget and Pay, so the other More pages open off it at `/page/<key>`.
 */
const NO_TAB_BAR: ReadonlyArray<{ match: RegExp; reason: string }> = [
  {
    match: /^flows\/account-(add|edit|delete)\.yaml id:account-form-/,
    reason: "the account form (accounts/new, accounts/[id]/edit) is a Stack screen over the tabs",
  },
  {
    match: /^flows\/account-(delete|detail)\.yaml id:account-(edit|history-toggle)$/,
    reason: "an account's page (accounts/[id]) is a Stack screen over the tabs",
  },
  {
    match: /^flows\/(budget|pay)\.yaml id:(budget-entry-form|pay-details)-save$/,
    reason: "Budget's and Pay's edit sheets are native Modal windows above the tab bar",
  },
  {
    match: /^flows\/(signed-out-)?calculators\.yaml id:(tool-|pay-rise-options|signed-out-go-)/,
    reason: "the tool list (/page/tools, signed-out /tools) and calculators/[slug] have no tab bar",
  },
  {
    match: /^flows\/check-in-walkthrough\.yaml id:check-in-(keep|done)$/,
    reason: "the monthly check-in is a Stack screen over the tabs",
  },
  {
    match:
      /^flows\/(connect-ai|debt|invoicing|mortgage|mortgage-estimates|pension|retirement|self-assessment)\.yaml /,
    reason: "Connect AI, Invoicing and the More pages off the default bar open at /page/<key>",
  },
  {
    match: /^flows\/(delete-account|settings-net-worth)\.yaml id:(delete-account-|settings-)/,
    reason: "Settings and its pages (settings/*) are Stack screens over the tabs",
  },
  {
    match: /^flows\/send-feedback\.yaml id:send-feedback-form-send$/,
    reason: "Send feedback (/feedback) is a Stack screen over the tabs",
  },
  {
    match: /^subflows\/close-section-intro\.yaml id:section-intro-close$/,
    reason: "a section's first-visit intro is a native Modal window above the tab bar",
  },
  {
    match: /^flows\/onboarding\.yaml /,
    reason: "setup (onboarding) is a Stack screen opened from Not set up, before any tab bar",
  },
  {
    match: /^flows\/(engine-check|terms-required)\.yaml /,
    reason: "signed out (sign-in's dev links) and the terms screen come before any tab bar",
  },
];

/** A scroll up, whose target arrives from under the page header, which every screen has. */
const SCROLLS_UP = /^\s+direction:\s*UP\s*$/m;

/**
 * The fastest a centred scroll down may swipe (Maestro's 0 to 100): at 10 a swipe drags about 330
 * points with no fling, so it cannot carry the control past the middle and under the header.
 */
const MAX_CENTRED_DOWN_SPEED = 10;

/** A YAML scalar without its surrounding quotes. */
function unquote(value: string): string {
  return value.trim().replace(/^(["'])(.*)\1$/, "$2");
}

/** The selector under a scroll's `element:`, as `id:<regex>`, `text:<regex>` or both. */
function scrollTarget(blockLines: Array<string>): string {
  const elementIndex = blockLines.findIndex((text) => /^\s+element:/.test(text));
  const elementLine = blockLines[elementIndex] ?? "";
  const bare = /^\s+element:\s*(\S.*)$/.exec(elementLine)?.[1];
  if (bare !== undefined) {
    return `text:${unquote(bare)}`;
  }
  const indent = elementLine.search(/\S/);
  const fields: Array<string> = [];
  for (const text of blockLines.slice(elementIndex + 1)) {
    if (text.trim() !== "" && text.search(/\S/) <= indent) {
      break;
    }
    const field = /^\s+(id|text):\s*(.*)$/.exec(text);
    if (field?.[1] !== undefined && field[2] !== undefined) {
      fields.push(`${field[1]}:${unquote(field[2])}`);
    }
  }
  return fields.join(" ");
}

/**
 * Each `- scrollUntilVisible` whose next command at the same list indent is a `- tapOn`, with the
 * scroll's own lines (up to that next command) and its target.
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
    const blockLines = lines.slice(start.index, next.index);
    return [
      {
        relPath: entry.relPath,
        line: start.index + 1,
        block: blockLines.join("\n"),
        target: scrollTarget(blockLines),
      },
    ];
  });
}

/** The no-tab-bar exemption a scroll falls under, if any: never one up, or to a tab screen's control. */
function exemptionFor(scroll: ScrollThenTap): string | undefined {
  if (SCROLLS_UP.test(scroll.block) || TAB_SCREEN_TARGET.test(scroll.target)) {
    return undefined;
  }
  return NO_TAB_BAR.find(({ match }) => match.test(`${scroll.relPath} ${scroll.target}`))?.reason;
}

const scrollTaps = allYaml.flatMap(scrollsThenTaps);
const mustCentre = scrollTaps.filter((scroll) => exemptionFor(scroll) === undefined);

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
    expect(mustCentre.length).toBeGreaterThan(0);
  });

  it.each(mustCentre.map((scroll) => [`${scroll.relPath}:${scroll.line}`, scroll.block]))(
    "%s centres what it scrolls to before the tap",
    (_where, block) => {
      expect(block).toMatch(/^\s+centerElement:\s*true\s*$/m);
    },
  );

  it.each(
    // A scroll with no direction scrolls down, as Maestro's default.
    mustCentre.flatMap((scroll) =>
      SCROLLS_UP.test(scroll.block) ? [] : [[`${scroll.relPath}:${scroll.line}`, scroll.block]],
    ),
  )("%s scrolls down slowly enough to stop below the header", (_where, block) => {
    const speed = /^\s+speed:\s*(\d+)\s*$/m.exec(block)?.[1];
    expect(speed).toBeDefined();
    expect(Number(speed)).toBeLessThanOrEqual(MAX_CENTRED_DOWN_SPEED);
  });

  it.each(NO_TAB_BAR.map(({ match, reason }) => [reason, match]))(
    "the exemption for %s still covers a scroll",
    (_reason, match) => {
      expect(
        scrollTaps.some(
          (scroll) =>
            exemptionFor(scroll) !== undefined && match.test(`${scroll.relPath} ${scroll.target}`),
        ),
      ).toBe(true);
    },
  );

  // The tour's Next ends its page: straight after a scroll iOS can leave it cut off above the home
  // indicator, still counted as on screen, and the tap misses. The subflow scrolls to the end first.
  it("presses the tour's Next only through subflows/intro-tour-next.yaml", () => {
    const pressing = allYaml.filter((entry) => entry.content.includes('intro-tour-next"'));
    expect(pressing.map((entry) => entry.relPath)).toEqual(["subflows/intro-tour-next.yaml"]);
    expect(pressing[0]?.content).toMatch(/^- scroll\n- tapOn:\n {4}id: "intro-tour-next"$/m);
  });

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
