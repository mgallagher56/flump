import { HOME_SECTION_KEYS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  balanceCardWords,
  breathingRoomLine,
  budgetCardWords,
  debtCardWords,
  HOME_CARD,
  HOME_SECTION,
  moveSectionLabel,
  sectionMoved,
  taxCardWords,
} from "./homeCards.js";

const TAX = { known: false, notes: [], notice: null, missing: [], hasRecords: true };
const DEBT = { hasDebt: true, aprUnknown: false, hasDate: true, assumesRevertRate: false };

describe("Home's cards", () => {
  it("names every section that can be shown", () => {
    const titles = new Map(Object.entries(HOME_CARD).map(([key, card]) => [key, card.title]));
    for (const key of HOME_SECTION_KEYS) {
      expect(titles.get(key)).toBe(HOME_SECTION[key].label);
    }
  });

  it("budget: breathing room when known, the refusal when refused, else the way to add one", () => {
    expect(breathingRoomLine(1.5)).toBe("Breathing room: about 1.5 months");
    expect(budgetCardWords({ known: true, monthsOfCover: 1.5, notice: null })).toEqual({
      line: "Breathing room: about 1.5 months",
      link: { label: "Open budget", to: "open" },
    });
    expect(budgetCardWords({ known: true, monthsOfCover: null, notice: null }).line).toBe(
      "Bills and living costs in your budget.",
    );
    expect(
      budgetCardWords({ known: false, spendingMissing: true, monthsOfCover: null, notice: null })
        .link,
    ).toEqual({ label: "Add your spending", to: "add" });
    expect(budgetCardWords({ known: false, monthsOfCover: null, notice: "No rates." })).toEqual({
      line: "No rates.",
      link: { label: "Open budget", to: "open" },
    });
    expect(budgetCardWords({ known: false, monthsOfCover: null, notice: null }).link).toEqual({
      label: "Add your budget",
      to: "add",
    });
  });

  it("debt: says what the date assumes, or what is missing for one", () => {
    expect(debtCardWords(DEBT).line).toBe(
      "This estimate assumes you pay each minimum and move a cleared debt's payment to the next.",
    );
    expect(debtCardWords({ ...DEBT, assumesRevertRate: true }).line).toBe(
      "This estimate assumes you pay each minimum and move a cleared debt's payment to the next, with an assumed APR once a 0% deal ends.",
    );
    expect(debtCardWords({ ...DEBT, hasDate: false }).line).toBe(
      "Not paid off at the minimum payments you have added.",
    );
    expect(debtCardWords({ ...DEBT, hasDate: false, aprUnknown: true }).link.label).toBe(
      "Add your rates",
    );
    expect(debtCardWords({ ...DEBT, hasDebt: false }).link).toEqual({
      label: "Add a debt",
      to: "add",
    });
  });

  it("balances: a known one opens its page, an unknown one is added", () => {
    for (const key of ["savings", "pension", "mortgage"] as const) {
      expect(balanceCardWords(key, true).link.to).toBe("open");
      expect(balanceCardWords(key, false).link.to).toBe("add");
    }
  });

  it("tax: the notes with an estimate, else the refusal, the missing fact or the first step", () => {
    expect(taxCardWords({ ...TAX, known: true, notes: ["A note."] }).line).toBe(
      "Tax on income not taxed through PAYE. A note.",
    );
    expect(taxCardWords({ ...TAX, notice: "No rates." }).line).toBe("No rates.");
    expect(taxCardWords({ ...TAX, missing: ["annualSalary"] }).link).toEqual({
      label: "Add salary",
      to: "addSalary",
    });
    expect(taxCardWords({ ...TAX, missing: ["selfEmploymentRecords"] }).link.to).toBe(
      "addSelfEmployed",
    );
    expect(taxCardWords({ ...TAX, hasRecords: false })).toEqual({
      line: "Shown once you add income not taxed through PAYE.",
      link: { label: "Add income", to: "open" },
    });
  });

  it("names a move and says where the section went", () => {
    expect(moveSectionLabel("debt", -1)).toBe("Move Cards and loans up");
    expect(sectionMoved("savings", 2, 6)).toBe("Savings moved to position 2 of 6.");
  });
});
