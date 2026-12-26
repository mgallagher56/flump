import { describe, expect, it } from "vite-plus/test";

import {
  CHANGE_PREVIEW,
  changePreview,
  INVOICE_INCOME_ROWS,
  INVOICE_STATUS_ROWS,
  JOINED_PREVIEW,
  joinedPreviewFor,
  PREVIEW,
  previewFor,
} from "./fixtures.js";
import {
  deletedRecords,
  netWorthShown,
  hasUnasked,
  partlyReplaced,
  withMatchesAsked,
  reviewArrival,
  isCurrent,
  matchAccount,
  matchRows,
  openReview,
  previewAsk,
  reviewCommit,
  reviewPlan,
  shownReview,
  withPreview,
  withTicks,
} from "./open-review.js";
import type { OpenReview } from "./open-review.js";
import type { ImportPreview, MatchChoice } from "./review.js";

const HOME = "a0000000-0000-4000-8000-00000000000a";
const pick = (review: OpenReview, picks: Record<string, MatchChoice>): OpenReview => ({
  ...review,
  picks: { ...review.picks, ...picks },
});
const answered = (review: OpenReview): OpenReview =>
  withPreview(review, joinedPreviewFor(JOINED_PREVIEW, previewAsk(review)));
const planOf = (review: OpenReview) => reviewPlan(shownReview(review), review.choices);

const HOUSE_PREVIEW: ImportPreview = {
  ...JOINED_PREVIEW,
  matches: [
    {
      id: "home",
      area: "accounts",
      name: "Home",
      value: 250_000,
      rows: [{ part: "accounts", ref: "house", name: "My house", value: 260_000 }],
      choices: ["file", "saved", "both"],
      suggested: "file",
      choice: "file",
      version: "v-home",
    },
  ],
  accounts: [
    {
      ref: "house",
      name: "My house",
      type: "Property",
      mappedAccountId: HOME,
      suggestedAccountId: null,
      details: {},
    },
  ],
  rows: [
    {
      key: "house:2026-10",
      ref: "house",
      month: "2026-10",
      value: 260_000,
      status: "new",
      needsTick: false,
    },
  ],
  changes: [],
};

describe("a review of accounts and other records together", () => {
  it("opens on the suggested choices, and the preview shows them", () => {
    const review = openReview(JOINED_PREVIEW);
    expect(isCurrent(review)).toBe(true);
    expect(previewAsk(review)).toEqual({
      accountMap: { current: null, easy: null, "cash-isa": null, card: null },
      matches: { cash: "file", debts: "file", housing: "saved", living: "file" },
    });
  });

  it("leaves out the file's rows where Flump's own figure is kept", () => {
    // By hand: 4 accounts, 5 balances; 4 budget lines and a goal. Rent stays as it is in Flump.
    const shown = shownReview(openReview(JOINED_PREVIEW));
    expect(shown.changes.map((c) => c.ref)).toEqual(["food", "energy", "car", "phone", "goal"]);
    expect(planOf(openReview(JOINED_PREVIEW))).toMatchObject({
      balances: { accounts: 4, new: 5 },
      changes: { add: 5 },
      writes: 14,
    });
  });

  it("holds a change back when the account it names is left out", () => {
    const review = answered(pick(openReview(JOINED_PREVIEW), { cash: "saved" }));
    const shown = shownReview(review);
    expect(shown.preview.accounts.map((a) => a.ref)).toEqual(["current", "card"]);
    expect(shown.preview.rows.map((r) => r.ref)).toEqual(["current", "card"]);
    expect(shown.changes.at(-1)).toMatchObject({
      ref: "goal",
      status: "blocked",
      code: "account_left_out",
    });
    expect(reviewCommit(review).rows).toEqual(["food", "energy", "car", "phone"]);
  });

  it("brings the change back, still ticked, when the account is", () => {
    const left = answered(pick(openReview(JOINED_PREVIEW), { cash: "saved" }));
    const ticksChanged = withTicks(left, (_, ticked) =>
      [...ticked].filter((ref) => ref !== "food"),
    );
    const back = answered(pick(ticksChanged, { cash: "file" }));
    expect(reviewCommit(back).rows).toEqual(["energy", "car", "phone", "goal"]);
  });

  it("is out of date until the preview answers a new choice", () => {
    const review = pick(openReview(JOINED_PREVIEW), { debts: "both" });
    expect(isCurrent(review)).toBe(false);
    expect(isCurrent(answered(review))).toBe(true);
  });

  it("ignores a choice the match no longer offers", () => {
    const [cash] = JOINED_PREVIEW.matches ?? [];
    const review = pick(
      openReview({ ...JOINED_PREVIEW, matches: cash ? [{ ...cash, choices: ["file"] }] : [] }),
      { cash: "saved" },
    );
    expect(previewAsk(review).matches).toEqual({ cash: "file" });
  });

  it("saves both parts, each match with the version that was shown", () => {
    expect(reviewCommit(withMatchesAsked(openReview(JOINED_PREVIEW)))).toEqual({
      parts: ["accounts", "changes"],
      matches: [
        { id: "cash", choice: "file", version: "v-cash" },
        { id: "debts", choice: "file", version: "v-debts" },
        { id: "housing", choice: "saved", version: "v-housing" },
        { id: "living", choice: "file", version: "v-living" },
      ],
      accountMap: { current: null, easy: null, "cash-isa": null, card: null },
      overwriteManual: [],
      rows: ["food", "energy", "car", "phone", "goal"],
    });
  });

  it("marks what can no longer be saved after a second look", () => {
    const review = openReview(JOINED_PREVIEW);
    const next: ImportPreview = {
      ...JOINED_PREVIEW,
      changes: JOINED_PREVIEW.changes?.map((c) =>
        c.ref === "food" ? { ...c, status: "blocked" as const, code: "duplicate" } : c,
      ),
    };
    const read = reviewArrival(review, next);
    expect(read).toMatchObject({ hasMore: false, hasLostReplaceTick: false, unticked: [] });
    expect(read.review.changed).toEqual(new Set(["food"]));
    expect(reviewCommit(read.review).rows).toEqual(["energy", "car", "phone", "goal"]);
  });
});

const withRows = (rows: ImportPreview["rows"]): ImportPreview => ({ ...JOINED_PREVIEW, rows });

describe("what a second look says", () => {
  const row = (JOINED_PREVIEW.rows ?? [])[0];

  it("says that more came", () => {
    const next = { ...JOINED_PREVIEW, version: 5 };
    expect(reviewArrival(openReview(JOINED_PREVIEW), next).hasMore).toBe(true);
  });

  it("says when a balance ticked to replace has changed", () => {
    if (!row) {
      throw new Error("no row");
    }
    const flagged = { ...row, status: "overwrite" as const, needsTick: true, prior: 1300 };
    const review = openReview(withRows([flagged]));
    const ticked = { ...review, choices: { ...review.choices, replace: new Set([row.key]) } };
    expect(reviewArrival(ticked, withRows([flagged])).hasLostReplaceTick).toBe(false);
    expect(reviewArrival(ticked, withRows([{ ...flagged, prior: 1350 }]))).toMatchObject({
      hasLostReplaceTick: true,
    });
  });

  it("names a change that needs one the person left out", () => {
    const review = withTicks(openReview(JOINED_PREVIEW), (_, ticked) =>
      [...ticked].filter((ref) => ref !== "food"),
    );
    const next: ImportPreview = {
      ...JOINED_PREVIEW,
      changes: JOINED_PREVIEW.changes?.map((c) =>
        c.ref === "goal" ? { ...c, requires: ["food"] } : c,
      ),
    };
    expect(reviewArrival(review, next).unticked.map((c) => c.ref)).toEqual(["goal"]);
  });
});

const partlyNames = (review: OpenReview) =>
  partlyReplaced(review, shownReview(review)).map((match) => match.id);

const deleted = (review: OpenReview) =>
  deletedRecords(review, shownReview(review)).map(({ kind, title }) => [kind, title]);

describe("set-up answers the person has been asked about", () => {
  it("never saves a choice for one that was not shown", () => {
    const early = openReview({ ...JOINED_PREVIEW, matches: [] });
    const review = answered(withPreview(early, JOINED_PREVIEW));
    expect(isCurrent(review)).toBe(true);
    expect(hasUnasked(review)).toBe(true);
    expect(reviewCommit(review).matches).toEqual([]);
    expect(hasUnasked(withMatchesAsked(review))).toBe(false);
  });

  it("asks again when what was shown has changed", () => {
    const review = withMatchesAsked(openReview(JOINED_PREVIEW));
    const matches = (JOINED_PREVIEW.matches ?? []).map((m) =>
      m.id === "cash" ? { ...m, version: "v-later" } : m,
    );
    expect(hasUnasked(withPreview(review, JOINED_PREVIEW))).toBe(false);
    expect(hasUnasked(withPreview(review, { ...JOINED_PREVIEW, matches }))).toBe(true);
  });

  it("names those replaced by only some of their rows", () => {
    const review = openReview(JOINED_PREVIEW);
    const without = (...refs: Array<string>) => ({
      ...review,
      choices: { ...review.choices, leftAccounts: new Set(refs) },
    });
    expect(partlyNames(review)).toEqual([]);
    expect(partlyNames(without("easy"))).toEqual(["cash"]);
    expect(partlyNames(without("easy", "cash-isa"))).toEqual([]);
    expect(partlyNames(answered(pick(without("easy"), { cash: "both" })))).toEqual([]);
    const noFood = withTicks(review, (_, ticked) => [...ticked].filter((ref) => ref !== "food"));
    expect(partlyNames(noFood)).toEqual(["living"]);
  });

  it("names one when the newest of its balances is left out", () => {
    const review = openReview(JOINED_PREVIEW);
    const newest = JOINED_PREVIEW.rows.filter((row) => row.ref === "easy").at(-1);
    const left = { ...review.choices, leftRows: new Set([newest?.key ?? ""]) };
    expect(partlyNames({ ...review, choices: left })).toEqual(["cash"]);
    expect(netWorthShown(review)).toEqual(JOINED_PREVIEW.netWorth);
    expect(netWorthShown({ ...review, choices: left })).toBeNull();
  });

  it("lists the set-up answers a save deletes, not those it writes over", () => {
    const review = openReview(JOINED_PREVIEW);
    expect(deleted(review)).toEqual([
      ["account", "Cash and emergency savings"],
      ["account", "Cards and loans"],
      ["budget_entry", "General living and outgoings"],
    ]);
    const all = pick(review, { cash: "both", debts: "saved", housing: "file", living: "both" });
    expect(deleted(all)).toEqual([]);
  });

  it("reads any ref an app may send as a plain name", () => {
    const [account] = JOINED_PREVIEW.accounts;
    if (!account) {
      throw new Error("no account");
    }
    const odd = { ...JOINED_PREVIEW, accounts: [{ ...account, ref: "constructor" }], rows: [] };
    expect(shownReview(openReview(odd)).map).toEqual({ constructor: null });
  });
});

describe("the warnings a save confirms", () => {
  it("sends only those that were confirmed", () => {
    const body = reviewCommit(openReview(CHANGE_PREVIEW), {
      deletes: true,
      businessDetails: false,
      invoiceStatus: true,
    });
    expect(body).toMatchObject({ confirmDeletes: true, confirmInvoiceStatus: true });
    expect(body).not.toHaveProperty("confirmBusinessDetails");
    expect(reviewCommit(openReview(CHANGE_PREVIEW), { businessDetails: true })).toHaveProperty(
      "confirmBusinessDetails",
      true,
    );
  });
});

describe("the warning for income added to Self Assessment", () => {
  it("is confirmed on its own flag, only when such an invoice is ticked", () => {
    const review = openReview(changePreview([...INVOICE_STATUS_ROWS, ...INVOICE_INCOME_ROWS]));
    const flagsFor = (ref: string) =>
      reviewCommit({ ...review, ticked: new Set([ref]) }, { invoiceStatus: true });
    expect(flagsFor("p1")).not.toHaveProperty("confirmInvoiceIncome");
    expect(flagsFor("s2")).toMatchObject({ rows: ["s2"], confirmInvoiceIncome: true });
  });
});

describe("an account taken in place of a set-up answer", () => {
  it("shows the saved account, and leaves the match to say so when saving", () => {
    const review = openReview(HOUSE_PREVIEW);
    expect(isCurrent(review)).toBe(true);
    expect(shownReview(review).map).toEqual({ house: HOME });
    expect(planOf(review).balances).toMatchObject({ accounts: 0, new: 1 });
    expect(reviewCommit(withMatchesAsked(review))).toMatchObject({
      accountMap: { house: null },
      matches: [{ id: "home", choice: "file", version: "v-home" }],
    });
  });

  it("keeps both when the person asks for a new account instead", () => {
    const review = matchAccount(openReview(HOUSE_PREVIEW), "house", null);
    expect(previewAsk(review)).toEqual({ accountMap: { house: null }, matches: { home: "both" } });
  });
});

describe("a review of one part", () => {
  it("asks and saves only what an older backend knows, for balances", () => {
    const review = openReview(previewFor(PREVIEW, {}));
    expect(Object.keys(previewAsk(review))).toEqual(["accountMap"]);
    expect(Object.keys(reviewCommit(review)).sort()).toEqual(["accountMap", "overwriteManual"]);
  });

  it("asks and saves only what an older backend knows, for changes", () => {
    const review = openReview(CHANGE_PREVIEW);
    expect(previewAsk(review)).toEqual({});
    expect(Object.keys(reviewCommit(review))).toEqual(["rows"]);
  });
});

describe("a match's rows", () => {
  it("lists a few, and adds up many", () => {
    const byId = new Map((JOINED_PREVIEW.matches ?? []).map((m) => [m.id, matchRows(m)]));
    // By hand: 6,250 + 3,000 = 9,250; 340 + 145 + 210 + 60 = 755.
    expect(byId.get("cash")).toMatchObject({ listed: [{}, {}], total: 9250 });
    expect(byId.get("living")).toEqual({ listed: null, total: 755 });
  });
});
