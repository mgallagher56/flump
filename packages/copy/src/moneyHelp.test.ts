import { ADVICE_PATTERNS } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { MONEY_HELP } from "./moneyHelp.js";

const entries = MONEY_HELP.groups.flatMap((group) => group.entries);
const words = [
  MONEY_HELP.title,
  MONEY_HELP.metaDescription,
  MONEY_HELP.intro,
  MONEY_HELP.opens,
  MONEY_HELP.notice,
  MONEY_HELP.foot,
  ...MONEY_HELP.groups.flatMap((group) => [group.heading, group.lead ?? ""]),
  ...entries.flatMap((entry) => [entry.name, entry.line]),
];

/** The owner's list (22 Dec 2026). A new host here is a new name on the page: his to approve. */
const APPROVED_HOSTS = [
  "england.shelter.org.uk",
  "nationaldebtline.org",
  "www.citizensadvice.org.uk",
  "www.fca.org.uk",
  "www.financial-ombudsman.org.uk",
  "www.fscs.org.uk",
  "www.gov.uk",
  "www.housingrights.org.uk",
  "www.mentalhealthandmoneyadvice.org",
  "www.moneyhelper.org.uk",
  "www.nidirect.gov.uk",
  "www.ofcom.org.uk",
  "www.reportfraud.police.uk",
  "www.scotland.police.uk",
];

describe("where to get help with money", () => {
  it("links only to the approved bodies, by plain links that carry no tracking", () => {
    const urls = entries.map((entry) => new URL(entry.url));
    for (const url of urls) {
      expect(APPROVED_HOSTS).toContain(url.hostname);
      expect([url.protocol, url.search, url.hash]).toEqual(["https:", "", ""]);
    }
    expect(new Set(entries.map((entry) => entry.url)).size).toBe(entries.length);
  });

  it("lists topics and their entries in alphabetical order, so none is featured", () => {
    const headings = MONEY_HELP.groups.map((group) => group.heading);
    expect(headings).toEqual([...headings].sort((a, b) => a.localeCompare(b, "en-GB")));
    for (const { entries: group } of MONEY_HELP.groups) {
      const names = group.map((entry) => entry.name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en-GB")));
    }
  });

  it("gives no advice and uses no em dash", () => {
    for (const text of words) {
      expect(text).not.toMatch(/\u2014|\bshould\b|\bmust\b|\bbest\b|\brecommend/i);
      for (const { id, pattern } of ADVICE_PATTERNS) {
        expect([id, text, pattern.test(text)]).toEqual([id, text, false]);
      }
    }
  });

  it("keeps the meta description within a search result's length", () => {
    expect(MONEY_HELP.metaDescription.length).toBeLessThanOrEqual(155);
  });
});
