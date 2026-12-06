import { describe, expect, it } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import {
  marketingDurations,
  marketingEasings,
  durations as primitiveDurations,
  easings as primitiveEasings,
} from "../../packages/tokens/src/motion";
import {
  breakpoints,
  dark,
  light,
  radii,
  sizes,
  spacing,
  zIndex,
} from "../../packages/tokens/src/native.generated";
import type { ShadowKey } from "../../packages/tokens/src/native.generated";
import { MOTION_STORAGE_KEY } from "../../packages/ui/src/hooks/motionScript";
import { THEME_STORAGE_KEY } from "../../packages/ui/src/hooks/themeScript";
import { buildBrandBook } from "./build";
import { REPO_ROOT, toCssIdent } from "./tokens";

const BRAND_DIR = resolve(REPO_ROOT, "docs/brand");
const HTML_PATH = resolve(BRAND_DIR, "BRAND-BOOK.html");
const README_PATH = resolve(BRAND_DIR, "README.md");

function decodeHtmlEntities(text: string): string {
  return (
    text
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&quot;", '"')
      .replaceAll("&#39;", "'")
      // Last, so "&amp;lt;" decodes to "&lt;" and not on to "<".
      .replaceAll("&amp;", "&")
  );
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replaceAll(/<!--[\s\S]*?-->/g, " ")
      .replaceAll(/<style\b[^>]*>[\s\S]*?<\/style\b[^>]*>/gi, " ")
      .replaceAll(/<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/gi, " ")
      .replaceAll(/<[^>]+>/g, " ")
      .replaceAll(/\s+/g, " ")
      .trim(),
  );
}

function extractBalancedElement(html: string, startIdx: number, tagName: string): string {
  const openRe = new RegExp(`<${tagName}\\b`, "gi");
  const closeRe = new RegExp(`</${tagName}>`, "gi");
  let depth = 0;
  let pos = startIdx;

  while (pos < html.length) {
    openRe.lastIndex = pos;
    closeRe.lastIndex = pos;
    const nextOpen = openRe.exec(html);
    const nextClose = closeRe.exec(html);

    if (!nextClose) {
      throw new Error(`Unclosed <${tagName}> starting at ${startIdx}`);
    }
    if (nextOpen && nextOpen.index < nextClose.index) {
      depth += 1;
      pos = nextOpen.index + nextOpen[0].length;
    } else {
      depth -= 1;
      pos = nextClose.index + nextClose[0].length;
      if (depth === 0) {
        return html.slice(startIdx, pos);
      }
    }
  }
  throw new Error(`Could not balance <${tagName}> starting at ${startIdx}`);
}

interface ParsedTokenElement {
  token: string;
  attrs: Record<string, string>;
  text: string;
}

function parseDataTokenElements(html: string): Array<ParsedTokenElement> {
  const results: Array<ParsedTokenElement> = [];
  const tagRe = /<([a-z0-9-]+)\b([^>]*\bdata-path="([^"]+)"[^>]*)>/gi;

  for (const match of html.matchAll(tagRe)) {
    const tagName = match[1];
    const attrString = match[2];
    const token = match[3];
    if (!tagName || !attrString || !token || match.index === undefined) {
      continue;
    }

    const attrs: Record<string, string> = {};
    for (const attrMatch of attrString.matchAll(/([a-z0-9-]+)="([^"]*)"/gi)) {
      const k = attrMatch[1];
      const v = attrMatch[2];
      if (k && v !== undefined) {
        attrs[k] = decodeHtmlEntities(v);
      }
    }

    const fullEl = extractBalancedElement(html, match.index, tagName);
    results.push({
      token,
      attrs,
      text: stripTags(fullEl),
    });
  }

  return results;
}

/** Whether `key` names one of `record`'s own keys. */
function hasKey<T extends object>(record: T, key: PropertyKey): key is keyof T {
  return key in record;
}

function resolveIndependentSingleValue(tokenPath: string): string | null {
  if (tokenPath.startsWith("spacing.")) {
    const key = tokenPath.slice("spacing.".length);
    if (hasKey(spacing, key)) {
      return `${spacing[key]}px`;
    }
  }
  if (tokenPath.startsWith("radii.")) {
    const key = tokenPath.slice("radii.".length);
    if (hasKey(radii, key)) {
      return `${radii[key]}px`;
    }
  }
  if (tokenPath.startsWith("sizes.")) {
    const key = tokenPath.slice("sizes.".length);
    if (hasKey(sizes, key)) {
      return `${sizes[key]}px`;
    }
  }
  if (tokenPath.startsWith("zIndex.")) {
    const key = tokenPath.slice("zIndex.".length);
    if (hasKey(zIndex, key)) {
      return String(zIndex[key]);
    }
  }
  if (tokenPath.startsWith("breakpoints.")) {
    const key = tokenPath.slice("breakpoints.".length);
    if (hasKey(breakpoints, key)) {
      return `${breakpoints[key]}px`;
    }
  }
  if (tokenPath.startsWith("durations.marketing.")) {
    const key = tokenPath.slice("durations.marketing.".length);
    if (hasKey(marketingDurations, key)) {
      return marketingDurations[key].value;
    }
  }
  if (tokenPath.startsWith("easings.marketing.")) {
    const key = tokenPath.slice("easings.marketing.".length);
    if (hasKey(marketingEasings, key)) {
      return marketingEasings[key].value;
    }
  }
  if (tokenPath.startsWith("durations.")) {
    const key = tokenPath.slice("durations.".length);
    if (hasKey(primitiveDurations, key)) {
      return primitiveDurations[key].value;
    }
  }
  if (tokenPath.startsWith("easings.")) {
    const key = tokenPath.slice("easings.".length);
    if (hasKey(primitiveEasings, key)) {
      return primitiveEasings[key].value;
    }
  }
  return null;
}

describe("Flump brand book", () => {
  const committedHtml = readFileSync(HTML_PATH, "utf8");

  it("(a) building in memory matches the committed docs/brand/BRAND-BOOK.html", () => {
    const built = buildBrandBook();
    expect(built).toBe(committedHtml);
  });

  it("asks search engines not to index or follow it, as the marketing site serves it at an unlisted address", () => {
    const head = committedHtml.slice(0, committedHtml.indexOf("</head>"));
    expect(head).toContain('<meta name="robots" content="noindex, nofollow">');
  });

  it("writes only attribute-less inline script tags, which the marketing server stamps with its CSP nonce", () => {
    const tags = committedHtml.match(/<script\b[^>]*>/gi) ?? [];
    expect(tags.length).toBeGreaterThan(0);
    expect(new Set(tags)).toEqual(new Set(["<script>"]));
  });

  it("has no inline event handler and no outside or src script, so a CSP nonce covers every script", () => {
    expect(committedHtml).not.toMatch(/<[a-z][^>]*\son[a-z]+\s*=/i);
    expect(committedHtml).not.toMatch(/<script\b[^>]*\bsrc\s*=/i);
    expect(committedHtml).not.toMatch(/javascript:/i);
  });

  it("saves the reader's choices under the keys the marketing site already uses and discloses", () => {
    const scripts = [...committedHtml.matchAll(/<script>([\s\S]*?)<\/script\b[^>]*>/gi)].map(
      (m) => m[1] ?? "",
    );
    const code = scripts.join("\n");
    const keys = [...code.matchAll(/["'](flump[-\w.]*)["']/g)].map((m) => m[1]);
    expect(new Set(keys)).toEqual(new Set([THEME_STORAGE_KEY, MOTION_STORAGE_KEY]));
    // Written only by the controls' click handlers, never on load: the one writer is writeStorage.
    expect(code.match(/localStorage\.(?:setItem|removeItem)\(/g)).toHaveLength(2);
    const writes = [...code.matchAll(/writeStorage\(([A-Z]+_KEY[^;]*)\);/g)].map((m) => m[1]);
    expect(writes).toEqual([
      'THEME_KEY, choice === "system" ? null : choice',
      'MOTION_KEY, next ? "reduce" : null',
    ]);
    for (const call of ["writeStorage(THEME_KEY", "writeStorage(MOTION_KEY"]) {
      const at = code.indexOf(call);
      expect(code.lastIndexOf('addEventListener("click"', at)).toBeGreaterThan(
        code.lastIndexOf("function ", at),
      );
    }
  });

  it("(b) every data-path element and CSS custom property matches native.generated.ts and primitives", () => {
    const elements = parseDataTokenElements(committedHtml);
    expect(elements.length).toBeGreaterThan(80);

    const styleMatch = committedHtml.match(/<style>([\s\S]*?)<\/style>/);
    expect(styleMatch).not.toBeNull();
    const css = styleMatch?.[1] ?? "";

    const rootBlockMatch = css.match(/:root\s*\{([\s\S]*?)\n\}/);
    const systemDarkBlockMatch = css.match(
      /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\)\s*\{([\s\S]*?)\n\s*\}/,
    );
    const explicitDarkBlockMatch = css.match(/:root\[data-theme="dark"\]\s*\{([\s\S]*?)\n\}/);
    const explicitLightBlockMatch = css.match(/:root\[data-theme="light"\]\s*\{([\s\S]*?)\n\}/);

    expect(rootBlockMatch).not.toBeNull();
    expect(systemDarkBlockMatch).not.toBeNull();
    expect(explicitDarkBlockMatch).not.toBeNull();
    expect(explicitLightBlockMatch).not.toBeNull();

    const lightRootCss = rootBlockMatch?.[1] ?? "";
    const systemDarkCss = systemDarkBlockMatch?.[1] ?? "";
    const explicitDarkCss = explicitDarkBlockMatch?.[1] ?? "";
    const explicitLightCss = explicitLightBlockMatch?.[1] ?? "";

    for (const el of elements) {
      const colorKey = el.token;
      if (hasKey(light.colors, colorKey)) {
        const key = colorKey;
        const expectedLight = light.colors[key];
        const expectedDark = dark.colors[key];
        expect(el.attrs["data-light"]).toBe(expectedLight);
        expect(el.attrs["data-dark"]).toBe(expectedDark);
        expect(el.text).toContain(expectedLight);
        expect(el.text).toContain(expectedDark);

        const cssProp = `--color-${toCssIdent(key)}`;
        expect(lightRootCss).toContain(`${cssProp}: ${expectedLight};`);
        expect(explicitLightCss).toContain(`${cssProp}: ${expectedLight};`);
        expect(systemDarkCss).toContain(`${cssProp}: ${expectedDark};`);
        expect(explicitDarkCss).toContain(`${cssProp}: ${expectedDark};`);
      } else if (el.token.startsWith("shadows.")) {
        const key = el.token.slice("shadows.".length) as ShadowKey;
        expect(key in light.shadows).toBe(true);
        const expectedLight = light.shadows[key];
        const expectedDark = dark.shadows[key];
        expect(el.attrs["data-light"]).toBe(expectedLight);
        expect(el.attrs["data-dark"]).toBe(expectedDark);
        expect(el.text).toContain(expectedLight);
        expect(el.text).toContain(expectedDark);

        const cssProp = `--shadow-${toCssIdent(key)}`;
        expect(lightRootCss).toContain(`${cssProp}: ${expectedLight};`);
        expect(explicitLightCss).toContain(`${cssProp}: ${expectedLight};`);
        expect(systemDarkCss).toContain(`${cssProp}: ${expectedDark};`);
        expect(explicitDarkCss).toContain(`${cssProp}: ${expectedDark};`);
      } else {
        const expected = resolveIndependentSingleValue(el.token);
        expect(expected).not.toBeNull();
        expect(el.attrs["data-value"]).toBe(expected ?? "");
        expect(el.text).toContain(expected ?? "");
      }
    }
  });

  it("(c) allows only short inline scripts with zero external requests, external assets, em dashes or internal jargon", () => {
    expect(committedHtml.toLowerCase()).not.toContain("<link");
    expect(committedHtml).not.toMatch(/<script\b[^>]*\bsrc\s*=/i);
    expect(committedHtml).not.toMatch(/(?:src|href)\s*=\s*["'](?:https?:)?\/\//i);
    expect(committedHtml).not.toMatch(/url\(\s*["']?(?:https?:)?\/\//i);
    expect(committedHtml).not.toMatch(/@import\s+[^;]*(?:https?:)?\/\//i);
    expect(committedHtml).not.toMatch(/https?:\/\//i);

    const scriptBlocks = [
      ...committedHtml.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi),
    ];
    expect(scriptBlocks.length).toBeGreaterThanOrEqual(1);
    for (const match of scriptBlocks) {
      const code = match[1] ?? "";
      expect(code.trim().length).toBeGreaterThan(0);
      expect(code.length).toBeLessThan(4000);
      for (const line of code.split("\n")) {
        expect(line.length).toBeLessThan(220);
      }
      expect(code).not.toMatch(/\b(?:fetch|XMLHttpRequest|WebSocket)\b/);
      expect(code).not.toMatch(/\bimport\s*\(/);
      expect(code).not.toMatch(/\/\*!/);
      expect(code).not.toMatch(/\b(?:gsap|THREE|jQuery|webpack)\b/);
      expect(code).not.toContain("//");
    }

    expect(committedHtml).toContain('data-theme-choice="system"');
    expect(committedHtml).toContain('data-theme-choice="light"');
    expect(committedHtml).toContain('data-theme-choice="dark"');
    expect(committedHtml).toContain("data-motion-toggle");
    expect(committedHtml).toContain(':root[data-motion="reduce"]');

    expect(committedHtml).toContain("font-family: 'Plus Jakarta Sans Variable'");
    expect(committedHtml).toContain("font-family: 'Inter Variable'");
    expect(committedHtml).toContain("data:font/woff2;base64,");

    expect(committedHtml).not.toContain("—");
    expect(readFileSync(README_PATH, "utf8")).not.toContain("—");
    const mainIdx = committedHtml.indexOf("<main");
    expect(mainIdx).toBeGreaterThan(-1);
    expect(stripTags(committedHtml.slice(mainIdx))).not.toContain("!");

    expect(committedHtml).toContain('href="#evolution"');
    expect(committedHtml).toContain('<section class="chapter" id="evolution">');
    expect(committedHtml).toContain('href="#reference"');
    expect(committedHtml).toContain('<section class="chapter" id="reference">');

    const refIdx = committedHtml.indexOf('<section class="chapter" id="reference">');
    expect(refIdx).toBeGreaterThan(mainIdx);
    const visibleChaptersHtml = committedHtml.slice(mainIdx, refIdx);
    expect(visibleChaptersHtml).not.toMatch(/<table\b/i);

    for (const marker of [
      'data-ui-specimen="button"',
      'data-ui-specimen="card"',
      'data-ui-specimen="example-tag"',
      'data-ui-specimen="status-badge"',
      'data-ui-specimen="icon-tile"',
      'data-motion-demo="hero-orbs"',
      'data-motion-demo="bubble-field"',
      'data-motion-demo="tilt-light"',
      'data-motion-demo="assembling-hero"',
      'data-motion-demo="entrance"',
      'data-motion-demo="count-up"',
      'data-motion-demo="timing-scale"',
      'data-motion-demo="drawn-chart"',
    ]) {
      expect(visibleChaptersHtml).toContain(marker);
    }
    expect(committedHtml).toContain("@media print");

    const refHtml = committedHtml.slice(refIdx);
    const refDetails = [...refHtml.matchAll(/<details\b([^>]*)class="ref-section"([^>]*)>/gi)];
    expect(refDetails.length).toBeGreaterThanOrEqual(10);
    for (const d of refDetails) {
      expect(`${d[1] ?? ""} ${d[2] ?? ""}`).not.toMatch(/\bopen\b/i);
    }

    const visibleChaptersText = stripTags(visibleChaptersHtml);
    const forbiddenLabels = [
      /\bDirection [ABC]\b/i,
      /\bE(?:15|17|35|42)\b/,
      /\bPrototype 11\b/i,
      /\bp11b?\b/i,
      /\bPR \d+\b/i,
      /\b(?:STYLE-GUIDE|UX-GUIDELINES|COPY-GUIDE|ROLLOUT-PLAN|DECISIONS\.md)\b/,
      /\b(?:FlumpLogo|HomeLogo|HeroFigure|KpiStrip|PageBody|PageHeader|ScenarioZone|ResultBlock|ChartFigure|ChartTooltipContent|GlassOrb|ExampleTag|CarouselDots|useChartAnimation)\b/,
      /\bRule (?:C\d+|MC\d+|MK\d+|T\d+|CH\d+|L\d+|R\d+|S\d+|AT\d+|IL\d+)\b/,
      /\bSources:/,
      /packages\/tokens/,
      /docs\/ux\//,
      /\b(?:gsap|three\.js|WebGL)\b/i,
      /\bseamless\w*\b/i,
      /\brollout\b/i,
      /\b(?:surface|orb|chart|primary|text|border|material|durations|easings)\.[a-zA-Z]+\b/,
    ];
    for (const pattern of forbiddenLabels) {
      expect(visibleChaptersText).not.toMatch(pattern);
    }
  });

  it("(d) every referenced image and video exists with required attributes and stays under 4 MB per folder", () => {
    const imgTags = [...committedHtml.matchAll(/<img\b([^>]*)>/gi)];
    expect(imgTags.length).toBeGreaterThanOrEqual(2);

    const referencedHistory = new Set<string>();
    const referencedScreens = new Set<string>();
    for (const match of imgTags) {
      const attrs = match[1] ?? "";
      const src = attrs.match(/\bsrc="([^"]+)"/i)?.[1];
      const alt = attrs.match(/\balt="([^"]*)"/i)?.[1];
      const width = attrs.match(/\bwidth="(\d+)"/i)?.[1];
      const height = attrs.match(/\bheight="(\d+)"/i)?.[1];

      expect(src).toBeDefined();
      expect(alt).toBeDefined();
      expect((alt ?? "").trim().length).toBeGreaterThan(0);
      expect(Number(width)).toBeGreaterThan(0);
      expect(Number(height)).toBeGreaterThan(0);

      const srcPath = src ?? "";
      const target = resolve(BRAND_DIR, srcPath);
      expect(target.startsWith(`${BRAND_DIR}/`)).toBe(true);
      expect(existsSync(target)).toBe(true);

      if (srcPath.startsWith("assets/history/")) {
        referencedHistory.add(srcPath.slice("assets/history/".length));
      } else if (srcPath.startsWith("assets/screens/")) {
        referencedScreens.add(srcPath.slice("assets/screens/".length));
      }
    }

    expect(referencedHistory.size).toBeGreaterThanOrEqual(15);
    expect(referencedScreens.size).toBe(28);

    const historyDir = resolve(BRAND_DIR, "assets/history");
    const historyFiles = readdirSync(historyDir);
    expect(historyFiles.length).toBe(referencedHistory.size);

    let totalHistoryBytes = 0;
    for (const file of historyFiles) {
      expect(referencedHistory.has(file)).toBe(true);
      totalHistoryBytes += statSync(resolve(historyDir, file)).size;
    }
    expect(totalHistoryBytes).toBeLessThan(4 * 1024 * 1024);

    const screensDir = resolve(BRAND_DIR, "assets/screens");
    const screenFiles = readdirSync(screensDir);
    expect(screenFiles.length).toBe(referencedScreens.size);

    let totalScreenBytes = 0;
    for (const file of screenFiles) {
      expect(referencedScreens.has(file)).toBe(true);
      totalScreenBytes += statSync(resolve(screensDir, file)).size;
    }
    expect(totalScreenBytes).toBeLessThan(4 * 1024 * 1024);

    const videoTags = [...committedHtml.matchAll(/<video\b([^>]*)>([\s\S]*?)<\/video>/gi)];
    expect(videoTags.length).toBe(2);

    const referencedVideos = new Set<string>();
    for (const match of videoTags) {
      const attrs = match[1] ?? "";
      const body = match[2] ?? "";
      expect(attrs).not.toMatch(/\bcontrols\b/i);
      expect(attrs).toMatch(/\bmuted\b/i);
      expect(attrs).toMatch(/\bloop\b/i);
      expect(attrs).toMatch(/\bplaysinline\b/i);
      expect(attrs).toMatch(/\bpreload="metadata"/i);
      expect(attrs).not.toMatch(/\bautoplay\b/i);

      const poster = attrs.match(/\bposter="([^"]+)"/i)?.[1];
      expect(poster).toBeDefined();
      const posterTarget = resolve(BRAND_DIR, poster ?? "");
      expect(posterTarget.startsWith(`${BRAND_DIR}/`)).toBe(true);
      expect(existsSync(posterTarget)).toBe(true);

      const sourceSrc = body.match(/<source\b[^>]*\bsrc="([^"]+)"/i)?.[1];
      expect(sourceSrc).toBeDefined();
      const videoSrc = sourceSrc ?? "";
      expect(videoSrc.startsWith("assets/video/")).toBe(true);
      const videoTarget = resolve(BRAND_DIR, videoSrc);
      expect(videoTarget.startsWith(`${BRAND_DIR}/`)).toBe(true);
      expect(existsSync(videoTarget)).toBe(true);
      referencedVideos.add(videoSrc.slice("assets/video/".length));
    }

    const videoToggleButtons = [
      ...committedHtml.matchAll(/<button\b([^>]*\bdata-video-toggle="([^"]+)"[^>]*)>/gi),
    ];
    expect(videoToggleButtons.length).toBe(2);
    for (const btnMatch of videoToggleButtons) {
      expect(btnMatch[1]).toMatch(/\baria-label="[^"]+"/i);
    }

    const videoDir = resolve(BRAND_DIR, "assets/video");
    const videoFiles = readdirSync(videoDir);
    expect(videoFiles.length).toBe(referencedVideos.size);

    let totalVideoBytes = 0;
    for (const file of videoFiles) {
      expect(referencedVideos.has(file)).toBe(true);
      totalVideoBytes += statSync(resolve(videoDir, file)).size;
    }
    expect(totalVideoBytes).toBeLessThan(4 * 1024 * 1024);

    const htmlBytes = statSync(HTML_PATH).size;
    const iconBytes =
      statSync(resolve(BRAND_DIR, "assets/icon.png")).size +
      statSync(resolve(BRAND_DIR, "assets/adaptive-icon.png")).size;
    const totalBookBytes =
      htmlBytes + iconBytes + totalHistoryBytes + totalScreenBytes + totalVideoBytes;
    expect(totalBookBytes).toBeLessThan(12 * 1024 * 1024);
  });
});
