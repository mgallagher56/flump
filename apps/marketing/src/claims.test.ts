// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { ADVICE_PATTERNS, findAdviceHits } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";

/**
 * Claims regression guard (E7 T14, marketing only). Each phrase maps to a row in
 * docs/audit/plans/E7-claims-design.md. A match means a removed claim has come back.
 */
// The claim is banned, not the word: the privacy notice has to name UK GDPR.
const GDPR_CLAIM = /fully GDPR|GDPR[- ](compliant|ready|certified)/i;
const BANNED: Array<[RegExp, string]> = [
  [/TLS 1\.3/, "S3/S5/H1"],
  [/HSTS preload/i, "S5"],
  [/permanent erasure/i, "S7"],
  [/1 business day/i, "S9"],
  [/14-day/, "P8"],
  [/npx @flump\/mcp/, "A1"],
  [/mcp\.flump\.co\.uk/, "A2"],
  [/oauth-protected-resource/, "A2"],
  [
    /FCA-regulated|regulated by the Financial Conduct Authority|AISP regulations|\bAISP\b|\bPISP\b/i,
    "S1/S4/H1/H4",
  ],
  [/£9\.99|£7\.99/, "P3"],
  [/Registered in England/, "H10"],
  [/Strict PII anonymisation/i, "A4"],
  [/We never sell/i, "B"],
  [/Zero ads/i, "B"],
  [/not authorised by the Financial Conduct/i, "B"],
  [/encrypted at rest/i, "A"],
  [/256-bit/, "A"],
  [/bank[- ]grade/i, "A (no security-level claim we cannot back)"],
  [GDPR_CLAIM, "S2/S7 (no compliance claim without the owner's wording, D0)"],
  [/Open Banking/i, "S1/S4 (E7: no regulated-status or Open Banking claim)"],
  [/\bFCA\b/, "B"],
  [/hallucinat/i, "E"],
  [/\bnpx\b/, "E"],
  [
    /escapedTaxTrap|optimalSacrifice|reclaim your|tax trap escape/i,
    "E29-T4 (R2 advice-shaped copy)",
  ],
  [/No credit card/i, "E"],
  [
    /£4\.99|£49\b|billed annually|Annual billing/i,
    "P3 (E16 D10 b: no example price or billing toggle)",
  ],
  [
    /bank (connection|feeds?|sync)[^".]{0,40}(coming soon|planned)|coming soon[^".]{0,40}bank/i,
    "D1-b (E16 PR 12: signed-out copy promises no bank feed)",
  ],
  [/Pricing for Flump has not been announced/, "H5/P1 (one pricing statement)"],
  [
    /safe harbou?r|we will not (take|pursue) legal/i,
    "E20 Q13 (no legal promise in disclosure copy)",
  ],
];

function files(dir: string): Array<string> {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      return files(p);
    }
    return /\.tsx?$/.test(p) && !/\.(test|stories)\.tsx?$/.test(p) ? [p] : [];
  });
}

describe("claims guard", () => {
  const sources = files(join(__dirname)).map((f) => [f, readFileSync(f, "utf8")] as const);
  it.each(BANNED)("source contains no %s (register row %s)", (pattern, row) => {
    const hits = sources.filter(([, text]) => pattern.test(text)).map(([f]) => f);
    expect(hits, `Banned phrase ${pattern} (E7 register ${row}) found`).toEqual([]);
  });
});

/**
 * Public calculator copy (E16 PR 11, E42 PR 2): every marketing file that renders or wraps a
 * calculator, and the shared catalogue and guides, carry no hooks or feature claims the calculators
 * do not back. The marketing calculator pages left with E42 PR 2 (D9); the kept calculators now sit
 * on the area pages in short forms, so those files take their place here (coordinator sign-off,
 * 20 November 2026).
 */
describe("public calculator copy guard (E16 PR 11)", () => {
  const banned = /ENGINE|Mathematically|guaranteed|\bsyncs\b|\bmonitors\b|tax trap/i;
  const marketingCalculatorFiles = [
    join(__dirname, "pages", "AreaPage", "AreaPage.tsx"),
    join(__dirname, "components", "TryItSection", "TryItSection.tsx"),
    join(__dirname, "components", "PayRiseTeaser", "PayRiseTeaser.tsx"),
    join(__dirname, "components", "HomeWhereYouStand", "HomeWhereYouStand.tsx"),
    join(__dirname, "pages", "HomePage", "HomePage.tsx"),
    // The headings and lines round the short forms ("Try it with your own numbers").
    join(__dirname, "utils", "featureAreas.ts"),
    join(__dirname, "utils", "aiConnection.ts"),
    join(__dirname, "utils", "featureLinks.ts"),
    join(__dirname, "utils", "featuresPage.ts"),
  ];
  const toolSources = [
    ...marketingCalculatorFiles,
    ...files(join(__dirname, "..", "..", "..", "packages", "ui", "src", "tools")),
  ].map((f) => [f, readFileSync(f, "utf8")] as const);

  it("has no hook or unsupported claim", () => {
    expect(toolSources.length).toBeGreaterThanOrEqual(5);
    const hits = toolSources.filter(([, text]) => banned.test(text)).map(([f]) => f);
    expect(hits).toEqual([]);
  });

  it("uses no react-icons and no dollar icon in the files that show a calculator", () => {
    for (const [file, text] of toolSources.slice(0, marketingCalculatorFiles.length)) {
      expect(text, file).not.toMatch(/react-icons|FiDollarSign|DollarSign/);
    }
  });
});

/**
 * Sign-up CTA guard (E24-T3). The web app sign-up path appears only in utils/site.ts, so every
 * "Get started" goes to the same place and one edit changes them all. copy.test.ts refuses any
 * invite or waitlist wording.
 */
describe("sign-up CTA guard", () => {
  it("keeps the /signup path inside utils/site.ts", () => {
    const hits = files(join(__dirname))
      .filter((f) => !f.endsWith(join("utils", "site.ts")))
      .filter((f) => /\/sign-?up\b/i.test(readFileSync(f, "utf8")))
      .map((f) => f.slice(__dirname.length + 1));
    expect(hits).toEqual([]);
  });
});

describe("contact page guard (E7 S9)", () => {
  const text = readFileSync(join(__dirname, "pages/ContactPage/ContactPage.tsx"), "utf8");
  it("makes no response-time promise", () => {
    expect(text).not.toMatch(
      /business days?|within \d+|24 hours|48 hours|same day|quickly|promptly/i,
    );
  });
});

/**
 * Advice-language ratchet (E29-T3). Rows map to advice boundary rule ids (R1 to R8,
 * docs/compliance/advice-boundary-policy.md) instead of E7 register rows. A new hit fails, and so
 * does a stale entry below, so the list only shrinks. Rewrites are E29-T4.
 */
const ADVICE_ALLOWLIST: Array<{ file: string; patternId: string; owner: string }> = [];

describe("advice-language guard", () => {
  const found = new Set<string>();
  for (const [f, text] of files(join(__dirname)).map(
    (p) => [p, readFileSync(p, "utf8")] as const,
  )) {
    const rel = f.slice(__dirname.length + 1);
    for (const hit of findAdviceHits(text)) {
      found.add(`${rel}::${hit.id}`);
    }
  }
  const allowed = new Set(ADVICE_ALLOWLIST.map((e) => `${e.file}::${e.patternId}`));

  it("uses the shared lexicon", () => {
    expect(ADVICE_PATTERNS.length).toBeGreaterThan(0);
  });

  it("has no advice wording outside the allow-list", () => {
    expect([...found].filter((k) => !allowed.has(k))).toEqual([]);
  });

  it("has no stale allow-list entries", () => {
    expect([...allowed].filter((k) => !found.has(k))).toEqual([]);
  });
});

describe("GDPR claim pattern", () => {
  it.each([
    "We are GDPR compliant.",
    "GDPR-compliant by design",
    "GDPR ready",
    "Fully GDPR",
    "GDPR certified",
    "gdpr-compliant",
  ])("fails the claim %j", (text) => {
    expect(GDPR_CLAIM.test(text)).toBe(true);
  });

  it("passes a plain factual sentence that names UK GDPR", () => {
    expect(
      GDPR_CLAIM.test("Under UK GDPR you can ask us for a copy of the data we hold about you."),
    ).toBe(false);
  });
});
