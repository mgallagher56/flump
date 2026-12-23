// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ADVICE_PATTERNS } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { TOOL_SLUGS } from "../tools/toolCatalog";
import {
  getLearnGuide,
  isLearnSlug,
  LEARN_GUIDES,
  LEARN_INDEX_DESCRIPTION,
  LEARN_NOTICE,
  LEARN_SLUGS,
} from "./learnGuides";

/** Every reader-facing string of one guide. */
const textOf = (slug: (typeof LEARN_SLUGS)[number]) => {
  const guide = getLearnGuide(slug);
  return [
    guide.title,
    guide.description,
    ...guide.sections.flatMap((s) => [s.heading, ...s.body, ...(s.points ?? [])]),
    ...(guide.links ?? []).map((l) => l.label),
  ];
};

/**
 * Directive, hype and scare wording that the advice boundary (R1 to R3) and the copy guide (2.2,
 * 2.3, 7.4) keep out of guidance, beyond what the copy guard and advice lexicon already catch. The
 * same list as the calculator guides' test, plus words that turn a description into a grade.
 */
const DIRECTIVE_OR_JUDGING = [
  /\bshould\b/i,
  /\bmust\b(?! (?:enrol|offer|treat))/i,
  /\bbest\b/i,
  /\bworst\b/i,
  /\bsmart\b/i,
  /\bwise(ly)?\b/i,
  /\bmistakes?\b/i,
  /\bpitfalls?\b/i,
  /\btraps?\b/i,
  /\bavoid\b/i,
  /\bdanger/i,
  /\bhidden\b/i,
  /\bguarantee/i,
  /\brecommend/i,
  /\bstrateg(y|ies)\b/i,
  /\bhealthy\b/i,
  /\bresponsible\b/i,
  /\bdon'?t\b/i,
  /\bnever\b/i,
  /\balways\b/i,
];

describe("money guides", () => {
  it("lists every slug once, in display order, and finds each guide by it", () => {
    expect(new Set(LEARN_SLUGS).size).toBe(LEARN_SLUGS.length);
    expect(LEARN_GUIDES.map((g) => g.slug)).toEqual([...LEARN_SLUGS]);
    expect(isLearnSlug("understanding-debt")).toBe(true);
    expect(isLearnSlug("Understanding-Debt")).toBe(false);
    expect(isLearnSlug(undefined)).toBe(false);
  });

  it("gives each section an id unique within its guide", () => {
    for (const guide of LEARN_GUIDES) {
      const ids = guide.sections.map((s) => s.id);
      expect([guide.slug, new Set(ids).size]).toEqual([guide.slug, ids.length]);
    }
  });

  it("leaves no list empty: every section says something, and every list shown has an entry", () => {
    for (const guide of LEARN_GUIDES) {
      expect([guide.slug, guide.sections.length > 0]).toEqual([guide.slug, true]);
      expect([guide.slug, guide.links?.length === 0]).toEqual([guide.slug, false]);
      for (const { id, body, points } of guide.sections) {
        expect([guide.slug, id, body.length > 0]).toEqual([guide.slug, id, true]);
        expect([guide.slug, id, points?.length === 0]).toEqual([guide.slug, id, false]);
      }
    }
  });

  it("has a calculator for each topic a public calculator works with", () => {
    expect(LEARN_GUIDES.filter((g) => g.tools.length > 0).map((g) => g.slug)).toEqual([
      "money-habits",
      "reading-your-payslip",
      "costs-that-build-up",
      "understanding-debt",
      "understanding-mortgages",
      "understanding-investing",
    ]);
  });

  it("links only to calculators that exist and to GOV.UK pages", () => {
    for (const guide of LEARN_GUIDES) {
      for (const tool of guide.tools) {
        expect(TOOL_SLUGS).toContain(tool);
      }
      for (const link of guide.links ?? []) {
        expect(link.href).toMatch(/^https:\/\/www\.gov\.uk\//);
      }
    }
    // The income-above-£100,000 calculator is never featured (owner rule).
    expect(LEARN_GUIDES.flatMap((g) => g.tools)).not.toContain("uk-100k-tax-trap-calculator");
  });

  it("keeps directive, judging and scare words out of every guide", () => {
    for (const slug of LEARN_SLUGS) {
      for (const text of textOf(slug)) {
        for (const pattern of DIRECTIVE_OR_JUDGING) {
          expect([slug, text, pattern.test(text)]).toEqual([slug, text, false]);
        }
        for (const { id, pattern } of ADVICE_PATTERNS) {
          expect([slug, id, pattern.test(text)]).toEqual([slug, id, false]);
        }
      }
    }
  });

  it("keeps every sentence to 25 words at most (COPY-GUIDE 3.1)", () => {
    const strings = [LEARN_INDEX_DESCRIPTION, LEARN_NOTICE, ...LEARN_SLUGS.flatMap(textOf)];
    for (const text of strings) {
      for (const sentence of text.split(/(?<=[.:])\s+/)) {
        expect([sentence, sentence.split(/\s+/).length <= 25]).toEqual([sentence, true]);
      }
    }
  });

  it("stays free of React, so a server can read it for a sitemap", () => {
    const source = readFileSync(join(__dirname, "learnGuides.ts"), "utf8");
    const imports = [...source.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
    expect(imports).toEqual(["../tools/toolCatalog"]);
  });
});
