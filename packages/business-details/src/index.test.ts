import { describe, expect, it } from "vite-plus/test";
import {
  AI_QUESTIONS_PER_MONTH,
  assertLaunchReady,
  BUSINESS_DETAILS,
  companyLine,
  formatPrice,
  isPublicLaunch,
  LEGAL_PAGE_LINKS,
  LEGAL_REVIEW_NOTE,
  legalPageLink,
  placeholderFields,
  shortCompanyLine,
  ukDate,
} from "./index.js";
import type { BusinessDetails } from "./index.js";
import {
  hasUpcomingAcceptanceChange,
  LEGAL_PAGES,
  legalPage,
  legalPageFromHistory,
  versionInEffect,
  versionsAtLeastInEffect,
} from "./legalPages.js";

const realDetails = (): BusinessDetails => {
  const clone = structuredClone(BUSINESS_DETAILS);
  for (const field of Object.values(clone)) {
    field.isPlaceholder = false;
  }
  return clone;
};

/** The details with a stand-in legal name, as before the company was registered. */
const standInDetails = (): BusinessDetails => ({
  ...realDetails(),
  legalName: { value: "Stand-in Company Ltd", isPlaceholder: true },
});

describe("BUSINESS_DETAILS", () => {
  it("holds the registered company's details (owner, 22 December 2026)", () => {
    expect(BUSINESS_DETAILS.legalName).toEqual({ value: "Flump Tech Ltd", isPlaceholder: false });
    expect(BUSINESS_DETAILS.companyNumber).toEqual({ value: "17648881", isPlaceholder: false });
    // As in the ICO's confirmation of payment, 24 December 2026.
    expect(BUSINESS_DETAILS.icoRegistration).toEqual({ value: "ZC335894", isPlaceholder: false });
    expect(BUSINESS_DETAILS.registeredOffice).toEqual({
      value: "124 City Road, London, EC1V 2NX",
      isPlaceholder: false,
    });
    expect(BUSINESS_DETAILS.price).toEqual({
      value: { monthly: 4.99, annual: 44.99 },
      isPlaceholder: false,
    });
    expect(BUSINESS_DETAILS.priceForTwo.value).toEqual({ monthly: 7.49, annual: 64.99 });
  });

  it("keeps an email on the RFC 2606 .invalid domain while it is a placeholder, on flump.io once real", () => {
    for (const field of [BUSINESS_DETAILS.supportEmail, BUSINESS_DETAILS.securityContact]) {
      expect(field.value.endsWith(field.isPlaceholder ? ".invalid" : "@flump.io")).toBe(true);
    }
  });
});

// The documented stand-ins: an all-zero company number, an RFC 2606 `.invalid` mailbox, and
// "to be confirmed" wording. A field holding one must be flagged, or the launch guard would
// let it through. Once the owner replaces a value, its check simply no longer applies.
const isStandIn = (value: string) =>
  /^0+$/.test(value) || value.endsWith(".invalid") || /to be confirmed/i.test(value);

describe("BUSINESS_DETAILS shape for the launch guard", () => {
  const { price: _price, priceForTwo: _priceForTwo, ...textFields } = BUSINESS_DETAILS;
  const stringFields = Object.entries(textFields);

  it("gives every text field a non-empty value and a placeholder flag", () => {
    // Holds before and after launch: the guard reads `isPlaceholder`, and an empty or missing
    // value would print as blank text in every footer.
    for (const [key, field] of stringFields) {
      expect(typeof field.value, key).toBe("string");
      expect(field.value.length, key).toBeGreaterThan(0);
      expect(typeof field.isPlaceholder, key).toBe("boolean");
    }
    expect(typeof BUSINESS_DETAILS.price.isPlaceholder).toBe("boolean");
  });

  it("flags any value that is still a stand-in as a placeholder", () => {
    for (const [key, field] of stringFields) {
      if (isStandIn(field.value)) {
        expect(field.isPlaceholder, key).toBe(true);
      }
    }
  });
});

describe("formatPrice and companyLine", () => {
  it("formats en-GB", () => {
    expect(formatPrice(4.99)).toBe("£4.99");
    expect(formatPrice(49)).toBe("£49");
  });
  it("builds the footer line", () => {
    expect(companyLine(2026)).toBe(
      "© 2026 Flump Tech Ltd. Registered in England and Wales, company number 17648881. Registered office: 124 City Road, London, EC1V 2NX.",
    );
  });
});

describe("placeholderFields", () => {
  it("lists every placeholder with the strings that would leak into a build", () => {
    expect(placeholderFields(standInDetails())).toEqual([
      { key: "legalName", strings: ["Stand-in Company Ltd"] },
    ]);
  });
  it("lists none of today's details: every one is real", () => {
    expect(placeholderFields()).toEqual([]);
  });
  it("reports a stand-in price as its figures", () => {
    const details = realDetails();
    details.price = { ...details.price, isPlaceholder: true };
    expect(placeholderFields(details)).toEqual([{ key: "price", strings: ["£4.99", "£44.99"] }]);
  });
  it("reports a text field's own value as the text that would leak", () => {
    // Only the company number is still a stand-in here, so it is the one field listed, and the
    // leaking text is its own value.
    const details = realDetails();
    details.companyNumber = { value: "12345678", isPlaceholder: true };
    expect(placeholderFields(details)).toEqual([{ key: "companyNumber", strings: ["12345678"] }]);
  });
  it("is empty once every field is real", () => {
    expect(placeholderFields(realDetails())).toEqual([]);
  });
});

describe("launch guard", () => {
  it("detects a public launch only on exact true", () => {
    expect(isPublicLaunch({ ALLOW_INDEXING: "true" })).toBe(true);
    expect(isPublicLaunch({ FLUMP_LAUNCH: "true" })).toBe(true);
    expect(isPublicLaunch({ ALLOW_INDEXING: "1", FLUMP_LAUNCH: "TRUE" })).toBe(false);
    expect(isPublicLaunch({})).toBe(false);
  });
  it("fails a launch while placeholders remain", () => {
    expect(() => assertLaunchReady({ ALLOW_INDEXING: "true" }, standInDetails())).toThrow(
      /legalName/,
    );
    expect(() => assertLaunchReady({ FLUMP_LAUNCH: "true" }, standInDetails())).toThrow(
      /Launch blocked/,
    );
  });
  it("allows non-launch environments, even while a placeholder remains", () => {
    expect(() => assertLaunchReady({}, standInDetails())).not.toThrow();
  });
  it("allows a launch once every placeholder is replaced", () => {
    expect(() => assertLaunchReady({ ALLOW_INDEXING: "true" }, realDetails())).not.toThrow();
  });
});

describe("shortCompanyLine", () => {
  it("is the copyright year and the legal name only", () => {
    // "© " + 2026 + " " + the legal name, nothing else.
    expect(shortCompanyLine(2026)).toBe(`© 2026 ${BUSINESS_DETAILS.legalName.value}`);
    expect(shortCompanyLine(2026)).not.toContain("company number");
  });
});

describe("legal pages", () => {
  it("lists the four pages once each, with the path, link text and heading people see", () => {
    expect(LEGAL_PAGES.map(({ key, path, label, title }) => ({ key, path, label, title }))).toEqual(
      [
        { key: "privacy", path: "/privacy", label: "Privacy", title: "Privacy notice" },
        { key: "terms", path: "/terms", label: "Terms", title: "Terms of use" },
        {
          key: "cookies",
          path: "/cookies",
          label: "Cookies and storage",
          title: "Cookies and browser storage",
        },
        {
          key: "accessibility",
          path: "/accessibility",
          label: "Accessibility",
          title: "Accessibility statement",
        },
      ],
    );
  });

  it("gives every version of every page a number and a full en-GB date, never after it applies", () => {
    for (const page of LEGAL_PAGES) {
      for (const entry of page.history) {
        const name = `${page.key} ${entry.version}`;
        expect(entry.version, name).toMatch(/^\d+\.\d+$/);
        expect(entry.updated, name).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
        const written = Date.parse(`${entry.updated} UTC`);
        expect(written, name).toBeLessThanOrEqual(Date.parse(entry.effectiveFrom));
      }
    }
  });

  it("keeps each page's history newest first, with distinct versions and UK dates", () => {
    for (const page of LEGAL_PAGES) {
      expect(page.history[0]?.version, page.key).toBe(page.version);
      expect(page.history[0]?.updated, page.key).toBe(page.updated);
      const versions = page.history.map((entry) => entry.version);
      expect(new Set(versions).size, page.key).toBe(versions.length);
      const dates = page.history.map((entry) => entry.effectiveFrom);
      for (const date of dates) {
        expect(date, page.key).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
      // Newest first: each version applies no earlier than the one after it.
      expect([...dates].sort().reverse(), page.key).toEqual(dates);
    }
  });

  it("finds a page by key and refuses an unknown one", () => {
    expect(legalPage("terms").title).toBe("Terms of use");
    // @ts-expect-error -- the key type lists only the real legal pages, and this test checks an unknown key is refused
    expect(() => legalPage("nope")).toThrow("Unknown legal page: nope");
  });

  it("refuses a page with no versions, by name", () => {
    expect(() =>
      legalPageFromHistory({
        key: "terms",
        path: "/terms",
        label: "Terms",
        title: "Terms of use",
        history: [],
      }),
    ).toThrow("Legal page terms has no version");
  });

  it("links to the same pages, in the same order and with the same names, without their versions", () => {
    expect(LEGAL_PAGE_LINKS).toEqual(
      LEGAL_PAGES.map(({ key, path, label, title }) => ({ key, path, label, title })),
    );
    expect(LEGAL_PAGE_LINKS.map((link) => Object.keys(link).sort())).toEqual(
      Array.from({ length: 4 }, () => ["key", "label", "path", "title"]),
    );
    expect(legalPageLink("cookies")).toEqual({
      key: "cookies",
      path: "/cookies",
      label: "Cookies and storage",
      title: "Cookies and browser storage",
    });
    // @ts-expect-error -- the key type lists only the real legal pages, and this test checks an unknown key is refused
    expect(() => legalPageLink("nope")).toThrow("Unknown legal page: nope");
  });

  it("never credits a solicitor or the owner with the review", () => {
    expect(LEGAL_REVIEW_NOTE).toBe(
      "Written and checked with AI tools. A solicitor has not reviewed this page.",
    );
  });
});

describe("versions in effect (terms acceptance)", () => {
  it("reads the UK date, not the UTC one", () => {
    // 23:30 UTC on 31 March 2027 is 00:30 on 1 April in London (BST, UTC+1).
    expect(ukDate(new Date("2027-03-31T23:30:00Z"))).toBe("2027-04-01");
    // 23:30 UTC on 1 December 2026 is still 1 December in London (GMT).
    expect(ukDate(new Date("2026-12-01T23:30:00Z"))).toBe("2026-12-01");
  });

  it("gives the current terms and privacy versions on and after their dates", () => {
    // Terms history, newest first: 0.13 (no "test phase", written 26 December), 0.12 (view-only access, written 25 December), 0.11 (sharing a household), 0.10 (approved AI apps propose) and 0.9 (AI answers taken out, written 24 December), 0.8 (no invite needed), 0.7 (Flump Plus for two) and 0.6 (Group expenses), both written 23 December, and 0.5 (written 22 December, no lifetime option), all from 12 January 2027, 0.4 from 5 January 2027 (written 21 December, AI answers), 0.3
    // from 3 January 2027 (written 20 December, 14 days' notice),
    // 0.2 from 25 December 2026 (published 11 December, 14 days'
    // notice), 0.1 from 25 November. Privacy history: 0.24 (the advert that brought somebody, written 26 December), 0.23 (no "test phase"), 0.22 (view-only access), 0.21 (RevenueCat and set-up with an AI app), 0.20 (sharing a household) and 0.19 (past pay, written 24 December, from 12 January 2027), 0.18 (approved AI apps propose), 0.17 (AI answers taken out), 0.16 (changing the sign-in email), 0.15 (Flump Plus for two), 0.14 (Group expenses), 0.13 (number of children), 0.12 ("See plans"), 0.11 (counting visits) and 0.10 (AI answers), all from 5 January 2027, 0.9 (Flump Plus) from 20 December, 0.8 ("Send feedback" notes) and 0.7, both
    // from 11 December 2026 (the day each was published, owner 11 December), 0.6 from 10 December, 0.5 from 2 December, 0.4 from 26
    // November; 0.3, 0.2, 0.1 from 25 November.
    const on11 = new Date("2026-12-11T12:00:00Z");
    expect(versionInEffect("terms", on11).version).toBe("0.1");
    expect(versionsAtLeastInEffect("terms", on11)).toEqual([
      "0.14",
      "0.13",
      "0.12",
      "0.11",
      "0.10",
      "0.9",
      "0.8",
      "0.7",
      "0.6",
      "0.5",
      "0.4",
      "0.3",
      "0.2",
      "0.1",
    ]);
    // On 11 December, privacy 0.8 comes into force and only 0.8 satisfies it: 0.7, published the
    // same day, never applies on its own.
    expect(versionInEffect("privacy", on11).version).toBe("0.8");
    expect(versionsAtLeastInEffect("privacy", on11)).toEqual([
      "0.26",
      "0.25",
      "0.24",
      "0.23",
      "0.22",
      "0.21",
      "0.20",
      "0.19",
      "0.18",
      "0.17",
      "0.16",
      "0.15",
      "0.14",
      "0.13",
      "0.12",
      "0.11",
      "0.10",
      "0.9",
      "0.8",
    ]);
    // On 19 December 0.8 still applies; on 20 December 0.9 comes into force, alone.
    expect(versionInEffect("privacy", new Date("2026-12-19T12:00:00Z")).version).toBe("0.8");
    const on20 = new Date("2026-12-20T12:00:00Z");
    expect(versionInEffect("privacy", on20).version).toBe("0.9");
    expect(versionsAtLeastInEffect("privacy", on20)).toEqual([
      "0.26",
      "0.25",
      "0.24",
      "0.23",
      "0.22",
      "0.21",
      "0.20",
      "0.19",
      "0.18",
      "0.17",
      "0.16",
      "0.15",
      "0.14",
      "0.13",
      "0.12",
      "0.11",
      "0.10",
      "0.9",
    ]);
    // 23:30 GMT on 10 December is still 10 December in London: privacy 0.6 still applies.
    expect(versionInEffect("privacy", new Date("2026-12-10T23:30:00Z")).version).toBe("0.6");
    // On 24 December, the day before, terms 0.2 is still to come.
    const on24 = new Date("2026-12-24T12:00:00Z");
    expect(versionInEffect("terms", on24).version).toBe("0.1");
    expect(versionInEffect("privacy", on24).version).toBe("0.9");
    // On 25 December, terms 0.2 comes into force; 0.3 and 0.4 (still to come) also satisfy it.
    const on25 = new Date("2026-12-25T12:00:00Z");
    expect(versionInEffect("terms", on25).version).toBe("0.2");
    expect(versionsAtLeastInEffect("terms", on25)).toEqual([
      "0.14",
      "0.13",
      "0.12",
      "0.11",
      "0.10",
      "0.9",
      "0.8",
      "0.7",
      "0.6",
      "0.5",
      "0.4",
      "0.3",
      "0.2",
    ]);
    expect(versionInEffect("privacy", on25).version).toBe("0.9");
    expect(versionsAtLeastInEffect("privacy", on25)).toEqual([
      "0.26",
      "0.25",
      "0.24",
      "0.23",
      "0.22",
      "0.21",
      "0.20",
      "0.19",
      "0.18",
      "0.17",
      "0.16",
      "0.15",
      "0.14",
      "0.13",
      "0.12",
      "0.11",
      "0.10",
      "0.9",
    ]);
    // 20 December 2026 + 14 days = 3 January 2027: on 2 January terms 0.2 still applies; on 3
    // January terms 0.3 comes into force; it and 0.4 (still to come) satisfy it.
    expect(versionInEffect("terms", new Date("2027-01-02T12:00:00Z")).version).toBe("0.2");
    const on3Jan = new Date("2027-01-03T12:00:00Z");
    expect(versionInEffect("terms", on3Jan).version).toBe("0.3");
    expect(versionsAtLeastInEffect("terms", on3Jan)).toEqual([
      "0.14",
      "0.13",
      "0.12",
      "0.11",
      "0.10",
      "0.9",
      "0.8",
      "0.7",
      "0.6",
      "0.5",
      "0.4",
      "0.3",
    ]);
    // On 10 December, 0.6 was in force and 0.7 and 0.8 (still to come) also satisfy it.
    const now = new Date("2026-12-10T12:00:00Z");
    expect(versionInEffect("privacy", now).version).toBe("0.6");
    expect(versionsAtLeastInEffect("privacy", now)).toEqual([
      "0.26",
      "0.25",
      "0.24",
      "0.23",
      "0.22",
      "0.21",
      "0.20",
      "0.19",
      "0.18",
      "0.17",
      "0.16",
      "0.15",
      "0.14",
      "0.13",
      "0.12",
      "0.11",
      "0.10",
      "0.9",
      "0.8",
      "0.7",
      "0.6",
    ]);
    // On 2 December, 0.5 was in force and 0.6 to 0.8 (still to come) also satisfy it.
    const on2 = new Date("2026-12-02T12:00:00Z");
    expect(versionInEffect("privacy", on2).version).toBe("0.5");
    expect(versionsAtLeastInEffect("privacy", on2)).toEqual([
      "0.26",
      "0.25",
      "0.24",
      "0.23",
      "0.22",
      "0.21",
      "0.20",
      "0.19",
      "0.18",
      "0.17",
      "0.16",
      "0.15",
      "0.14",
      "0.13",
      "0.12",
      "0.11",
      "0.10",
      "0.9",
      "0.8",
      "0.7",
      "0.6",
      "0.5",
    ]);
    // On 26 November, 0.4 was in force and 0.5 to 0.8 (still to come) also satisfy it.
    const on26 = new Date("2026-11-26T12:00:00Z");
    expect(versionInEffect("privacy", on26).version).toBe("0.4");
    expect(versionsAtLeastInEffect("privacy", on26)).toEqual([
      "0.26",
      "0.25",
      "0.24",
      "0.23",
      "0.22",
      "0.21",
      "0.20",
      "0.19",
      "0.18",
      "0.17",
      "0.16",
      "0.15",
      "0.14",
      "0.13",
      "0.12",
      "0.11",
      "0.10",
      "0.9",
      "0.8",
      "0.7",
      "0.6",
      "0.5",
      "0.4",
    ]);
    // On 25 November, 0.3 was in force and 0.4 (still to come) also satisfies it.
    const before = new Date("2026-11-25T12:00:00Z");
    expect(versionInEffect("privacy", before).version).toBe("0.3");
  });

  it("brings privacy 0.18 and terms 0.4 into force together at UK midnight on 5 January 2027", () => {
    // Owner, 21 December 2026: both apply from 5 January 2027. January is GMT, so UK midnight is
    // UTC midnight. One second before it, terms 0.3 (from 3 January) and privacy 0.9 (from 20
    // December) are in force, and the new pair, agreed early, satisfies them too.
    const lastSecond = new Date("2027-01-04T23:59:59Z");
    expect(versionInEffect("terms", lastSecond).version).toBe("0.3");
    expect(versionInEffect("privacy", lastSecond).version).toBe("0.9");
    expect(versionsAtLeastInEffect("terms", lastSecond)).toEqual([
      "0.14",
      "0.13",
      "0.12",
      "0.11",
      "0.10",
      "0.9",
      "0.8",
      "0.7",
      "0.6",
      "0.5",
      "0.4",
      "0.3",
    ]);
    expect(versionsAtLeastInEffect("privacy", lastSecond)).toEqual([
      "0.26",
      "0.25",
      "0.24",
      "0.23",
      "0.22",
      "0.21",
      "0.20",
      "0.19",
      "0.18",
      "0.17",
      "0.16",
      "0.15",
      "0.14",
      "0.13",
      "0.12",
      "0.11",
      "0.10",
      "0.9",
    ]);
    // At midnight both change, and only the new pair, or a later one, satisfies them. "0.10" follows "0.9" by its
    // place in the history, not by comparing the strings (as text, "0.10" sorts before "0.9").
    const midnight = new Date("2027-01-05T00:00:00Z");
    expect(versionInEffect("terms", midnight).version).toBe("0.4");
    // Privacy 0.18 (approved AI apps propose) applies on the same day as 0.10 to 0.17, so none of
    // those ever applies on its own. Privacy 0.19 to 0.26, still to come, satisfy it when agreed early.
    expect(versionInEffect("privacy", midnight).version).toBe("0.18");
    expect(versionsAtLeastInEffect("terms", midnight)).toEqual([
      "0.14",
      "0.13",
      "0.12",
      "0.11",
      "0.10",
      "0.9",
      "0.8",
      "0.7",
      "0.6",
      "0.5",
      "0.4",
    ]);
    expect(versionsAtLeastInEffect("privacy", midnight)).toEqual([
      "0.26",
      "0.25",
      "0.24",
      "0.23",
      "0.22",
      "0.21",
      "0.20",
      "0.19",
      "0.18",
    ]);
  });

  it("brings terms 0.14 (Flump Plus reminders), with 0.5 to 0.13, and privacy 0.26, with 0.19 to 0.25, into force on 12 January 2027", () => {
    // Fable decider, 22 December 2026: 12 January, so the 14 days' notice holds if 0.13 is
    // released by 29 December. Privacy 0.26 applies with it, so people are asked once for both.
    // The day before, terms 0.4 and privacy 0.18 still apply.
    const lastSecond = new Date("2027-01-11T23:59:59Z");
    expect(versionInEffect("terms", lastSecond).version).toBe("0.4");
    expect(versionInEffect("privacy", lastSecond).version).toBe("0.18");
    const midnight = new Date("2027-01-12T00:00:00Z");
    expect(versionInEffect("terms", midnight).version).toBe("0.14");
    expect(versionsAtLeastInEffect("terms", midnight)).toEqual(["0.14"]);
    expect(versionInEffect("privacy", midnight).version).toBe("0.26");
    expect(versionsAtLeastInEffect("privacy", midnight)).toEqual(["0.26"]);
    expect(legalPage("terms")).toMatchObject({ version: "0.14", updated: "26 December 2026" });
    expect(legalPage("privacy")).toMatchObject({ version: "0.26", updated: "26 December 2026" });
  });

  it("has nothing coming once every newest version is in effect", () => {
    // The newest terms version (0.14) and the newest notice (0.26) both apply from 12 January 2027. 00:30
    // GMT on 12 January is 12 January in London.
    expect(hasUpcomingAcceptanceChange(new Date("2027-01-12T00:30:00Z"))).toBe(false);
    // The day before, terms 0.13 were still to come; on 3 January (terms 0.3 in force) too.
    expect(hasUpcomingAcceptanceChange(new Date("2027-01-11T12:00:00Z"))).toBe(true);
    expect(hasUpcomingAcceptanceChange(new Date("2027-01-03T12:00:00Z"))).toBe(true);
  });

  it("uses the first version for a date before any version applied", () => {
    // The e2e suites freeze the clock at 14 November 2026, before the first versions (25 November).
    const early = new Date("2026-11-14T12:00:00Z");
    expect(versionInEffect("terms", early).version).toBe("0.1");
    // The privacy notice's first version is 0.1; 0.2 to 0.26 satisfy it.
    expect(versionInEffect("privacy", early).version).toBe("0.1");
    expect(versionsAtLeastInEffect("privacy", early)).toEqual([
      "0.26",
      "0.25",
      "0.24",
      "0.23",
      "0.22",
      "0.21",
      "0.20",
      "0.19",
      "0.18",
      "0.17",
      "0.16",
      "0.15",
      "0.14",
      "0.13",
      "0.12",
      "0.11",
      "0.10",
      "0.9",
      "0.8",
      "0.7",
      "0.6",
      "0.5",
      "0.4",
      "0.3",
      "0.2",
      "0.1",
    ]);
  });
});

describe("versions with a change coming (a test history, not LEGAL_PAGES)", () => {
  // Terms 0.2 published, applying from 9 December 2026; 0.1 in force before that.
  const pages = [
    legalPageFromHistory({
      key: "terms",
      path: "/terms",
      label: "Terms",
      title: "Terms of use",
      history: [
        { version: "0.2", updated: "25 November 2026", effectiveFrom: "2026-12-09" },
        { version: "0.1", updated: "25 November 2026", effectiveFrom: "2026-11-25" },
      ],
    }),
    legalPageFromHistory({
      key: "privacy",
      path: "/privacy",
      label: "Privacy",
      title: "Privacy notice",
      history: [{ version: "0.2", updated: "25 November 2026", effectiveFrom: "2026-11-25" }],
    }),
  ];

  it("keeps the old version in force until the new one's date, in UK time", () => {
    expect(versionInEffect("terms", new Date("2026-12-08T23:59:00Z"), pages).version).toBe("0.1");
    expect(versionInEffect("terms", new Date("2026-12-09T00:00:00Z"), pages).version).toBe("0.2");
  });

  it("counts an early agreement to the newer version while the older one is in force", () => {
    expect(versionsAtLeastInEffect("terms", new Date("2026-12-01T12:00:00Z"), pages)).toEqual([
      "0.2",
      "0.1",
    ]);
    expect(versionsAtLeastInEffect("terms", new Date("2026-12-09T12:00:00Z"), pages)).toEqual([
      "0.2",
    ]);
  });

  it("refuses a list that lacks the page asked for, by name", () => {
    const termsOnly = pages.slice(0, 1);
    expect(() => versionInEffect("privacy", new Date("2026-12-09T12:00:00Z"), termsOnly)).toThrow(
      "Unknown legal page: privacy",
    );
  });

  it("refuses to pick a version in effect from an empty history, and sees no change coming in it", () => {
    const now = new Date("2026-12-09T12:00:00Z");
    const empty = pages.map((page) => ({ ...page, history: [] }));
    expect(() => versionInEffect("terms", now, empty)).toThrow("Legal page terms has no version");
    expect(hasUpcomingAcceptanceChange(now, empty)).toBe(false);
  });

  it("says a change is coming only before its date", () => {
    expect(hasUpcomingAcceptanceChange(new Date("2026-12-08T12:00:00Z"), pages)).toBe(true);
    expect(hasUpcomingAcceptanceChange(new Date("2026-12-09T12:00:00Z"), pages)).toBe(false);
  });
});

describe("AI_QUESTIONS_PER_MONTH", () => {
  it("gives the free plan 3 AI questions a month and Flump Plus 30", () => {
    // The owner's allowances, moved here from apps/backend plan.service.ts on 21 December 2026.
    expect(AI_QUESTIONS_PER_MONTH).toEqual({ free: 3, plus: 30 });
  });
});
