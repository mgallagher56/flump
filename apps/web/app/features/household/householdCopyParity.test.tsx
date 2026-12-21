import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { HouseholdRetirementMember } from "@flump/api-contract";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { fillCurrencySlots } from "~/testUtils/currencySlots";
import { HouseholdRetirementView } from "./components/HouseholdRetirementView/HouseholdRetirementView";
import { SHARE_RETIREMENT_LABEL } from "./components/WhatIShareSection/WhatIShareSection";
import type { HouseholdRetirementViewData } from "./household";

/**
 * The phone's Household view on Retirement (E34 C7) says what web's `HouseholdRetirementView`
 * says. The app keeps its words in `apps/mobile/src/copy/household.ts`; this test renders web's
 * view and pins the phone's words and lines to what it shows, so a web-only change fails at once.
 * The mobile file sits outside this project, so it is loaded by path (as the other copy parity
 * tests). Lines that name Settings on web are the phone's own (it has no Settings household tab).
 */
const MOBILE_COPY = resolve(import.meta.dirname, "../../../../mobile/src/copy/household.ts");

type Words = Record<string, string>;
interface MobileHousehold {
  HOUSEHOLD_SWITCH: Words;
  HOUSEHOLD_RETIREMENT: Words;
  HOUSEHOLD_SHARING: Words;
  HOUSEHOLD_CASES: ReadonlyArray<{ key: "lower" | "middle" | "higher"; label: string }>;
  yearlyPounds(value: number): string;
  memberName(addedBy: "you" | "other", otherName: string | null): string;
  memberAgeLine(member: HouseholdRetirementMember): string;
  memberIncomeBasisLine(member: HouseholdRetirementMember, singleSharer: boolean): string;
  memberIncomeUnavailableLine(member: HouseholdRetirementMember, singleSharer: boolean): string;
  targetDifferenceLine(differenceGbp: number): string;
  currentTargetLine(yearlyGbp: number | null): string;
}

async function load(): Promise<MobileHousehold> {
  const words: MobileHousehold = await import(/* @vite-ignore */ MOBILE_COPY);
  return words;
}

/** A web source file with its whitespace collapsed. */
const source = (path: string) =>
  fillCurrencySlots(readFileSync(resolve(import.meta.dirname, path), "utf8")).replaceAll(
    /\s+/g,
    " ",
  );

const yourIncome = { lower: 18_500, middle: 22_000, higher: 26_400 };
const you: HouseholdRetirementMember = {
  addedBy: "you",
  retirementAge: 65,
  alreadyRetired: false,
  includesStatePension: true,
  incomeUnavailable: null,
  yearlyIncomeAfterTaxGbp: yourIncome,
  statePensionYearlyGbp: 11_973,
};
const other: HouseholdRetirementMember = {
  addedBy: "other",
  retirementAge: null,
  alreadyRetired: true,
  includesStatePension: false,
  incomeUnavailable: null,
  yearlyIncomeAfterTaxGbp: { lower: 16_200, middle: 19_500, higher: 23_100 },
  statePensionYearlyGbp: null,
};

const BOTH: HouseholdRetirementViewData = {
  withName: null,
  retirement: {
    members: [you, other],
    combined: {
      fromLaterRetirement: true,
      yearlyIncomeAfterTaxGbp: { lower: 34_700, middle: 41_500, higher: 49_500 },
    },
    target: { yearlyGbp: 40_000, differenceGbp: { lower: -5300, middle: 0, higher: 9500 } },
  },
};

const show = (data: HouseholdRetirementViewData) =>
  render(
    <MemoryRouter>
      <HouseholdRetirementView data={data} onSaveTarget={() => undefined} />
    </MemoryRouter>,
  );

/** The text of an element, its spaces made plain. */
const text = (el: Element) => (el.textContent ?? "").replaceAll(/\s+/g, " ").trim();

afterEach(cleanup);

describe("the phone's Household retirement view says what web's says", () => {
  it("the switch's name and its two options", async () => {
    const { HOUSEHOLD_SWITCH: s } = await load();
    const viewSwitch = source("./components/HouseholdViewSwitch/HouseholdViewSwitch.tsx");
    expect(viewSwitch).toContain(`aria-label="${s.label}"`);
    expect(viewSwitch).toContain(`{ value: "me", label: "${s.me}" }`);
    expect(viewSwitch).toContain(`{ value: "household", label: "${s.household}" }`);
  });

  it("two members: names, ages, income lines, figures, State Pension, notes and the combined table", async () => {
    const m = await load();
    const r = m.HOUSEHOLD_RETIREMENT;
    show(BOTH);
    const yourCard = screen.getByTestId("household-retirement-member-you");
    const theirCard = screen.getByTestId("household-retirement-member-other");
    expect(within(yourCard).getByRole("heading").textContent).toBe(m.memberName("you", null));
    expect(within(theirCard).getByRole("heading").textContent).toBe(m.memberName("other", null));
    expect(within(yourCard).getByText(m.memberAgeLine(you))).toBeDefined();
    expect(within(theirCard).getByText(m.memberAgeLine(other))).toBeDefined();
    expect(within(yourCard).getByText(m.memberIncomeBasisLine(you, false))).toBeDefined();
    expect(within(theirCard).getByText(m.memberIncomeBasisLine(other, false))).toBeDefined();
    const yourCases = within(yourCard).getAllByRole("listitem").map(text);
    expect(yourCases).toEqual(
      m.HOUSEHOLD_CASES.map(({ label, key }) => `${label}${m.yearlyPounds(yourIncome[key])}`),
    );
    expect(text(yourCard)).toContain(`${r.statePension}${m.yearlyPounds(11_973)}`);
    expect(text(theirCard)).toContain(`${r.statePension}${r.notIncluded}`);
    expect(screen.getByTestId("household-retirement-per-person-note").textContent).toBe(
      r.perPersonTaxNote,
    );
    expect(screen.getByTestId("household-retirement-later-note").textContent).toBe(
      r.laterRetirementNote,
    );
    expect(screen.getByText(r.estimatesTitle)).toBeDefined();
    expect(screen.getByText(r.estimatesDescription)).toBeDefined();
    expect(screen.getByText(r.combinedTitle)).toBeDefined();
    expect(screen.getByText(r.combinedDescription)).toBeDefined();
    expect(screen.getByRole("columnheader", { name: r.comparedWithTarget })).toBeDefined();
    const rows = screen
      .getAllByRole("row")
      .slice(1)
      .map((row) => {
        const cells = within(row).getAllByRole("cell").map(text);
        return [within(row).getByRole("rowheader").textContent, ...cells];
      });
    expect(rows).toEqual([
      ["Lower", m.yearlyPounds(34_700), m.targetDifferenceLine(-5300)],
      ["Middle", m.yearlyPounds(41_500), m.targetDifferenceLine(0)],
      ["Higher", m.yearlyPounds(49_500), m.targetDifferenceLine(9500)],
    ]);
    expect(m.HOUSEHOLD_CASES.map((c) => c.label)).toEqual(["Lower", "Middle", "Higher"]);
  });

  it("the target section: its title, line, value, label and buttons", async () => {
    const m = await load();
    const r = m.HOUSEHOLD_RETIREMENT;
    show(BOTH);
    expect(screen.getByText(r.targetTitle)).toBeDefined();
    expect(screen.getByText(r.targetDescription)).toBeDefined();
    expect(text(screen.getByTestId("household-retirement-target-value"))).toBe(
      m.currentTargetLine(40_000),
    );
    expect(screen.getByLabelText(r.targetLabel)).toBeDefined();
    expect(screen.getByRole("button", { name: r.saveTarget })).toBeDefined();
    expect(screen.getByRole("button", { name: r.clearTarget })).toBeDefined();
    expect(screen.getByText(r.noticeLead, { exact: false })).toBeDefined();
    const view = source("./components/HouseholdRetirementView/HouseholdRetirementView.tsx");
    expect(view).toContain(`setFormError("${r.targetInvalid}")`);
    const route = source("../../routes/app.retirement.tsx");
    expect(route).toContain(`? "${r.targetCleared}"`);
    expect(route).toContain(`: "${r.targetSaved}"`);
  });

  it("no target, one sharer, unavailable incomes and no combined figure", async () => {
    const m = await load();
    const r = m.HOUSEHOLD_RETIREMENT;
    const ended = {
      ...you,
      incomeUnavailable: "planEnded" as const,
      yearlyIncomeAfterTaxGbp: null,
    };
    show({ withName: "Sam", retirement: { members: [ended], combined: null, target: null } });
    expect(screen.getByText(m.memberIncomeUnavailableLine(ended, true))).toBeDefined();
    expect(screen.getByText(r.combinedUnavailable)).toBeDefined();
    expect(text(screen.getByTestId("household-retirement-target-value"))).toBe(
      m.currentTargetLine(null),
    );
    cleanup();

    const theirTax = {
      ...other,
      incomeUnavailable: "taxNotWorkedOut" as const,
      yearlyIncomeAfterTaxGbp: null,
    };
    const yourTax = {
      ...you,
      incomeUnavailable: "taxNotWorkedOut" as const,
      yearlyIncomeAfterTaxGbp: null,
    };
    const theirEnd = {
      ...other,
      incomeUnavailable: "planEnded" as const,
      yearlyIncomeAfterTaxGbp: null,
    };
    show({
      withName: "Sam",
      retirement: { members: [yourTax, theirTax], combined: null, target: null },
    });
    expect(screen.getByText(m.memberIncomeUnavailableLine(yourTax, false))).toBeDefined();
    expect(screen.getByText(m.memberIncomeUnavailableLine(theirTax, false))).toBeDefined();
    expect(
      within(screen.getByTestId("household-retirement-member-other")).getByRole("heading")
        .textContent,
    ).toBe(m.memberName("other", "Sam"));
    cleanup();
    show({
      withName: "Sam",
      retirement: { members: [you, theirEnd], combined: null, target: null },
    });
    expect(screen.getByText(m.memberIncomeUnavailableLine(theirEnd, false))).toBeDefined();
    cleanup();
    show({
      withName: "Sam",
      retirement: {
        members: [{ ...you, includesStatePension: false }],
        combined: null,
        target: null,
      },
    });
    expect(
      screen.getByText(m.memberIncomeBasisLine({ ...you, includesStatePension: false }, true)),
    ).toBeDefined();
  });

  it("the empty state's title, and the sharing switch's label and web's hint", async () => {
    const m = await load();
    show({ withName: "Sam", retirement: { members: [], combined: null, target: null } });
    expect(screen.getByText(m.HOUSEHOLD_RETIREMENT.emptyTitle)).toBeDefined();
    expect(m.HOUSEHOLD_SHARING.label).toBe(SHARE_RETIREMENT_LABEL);
    const share = source("./components/WhatIShareSection/WhatIShareSection.tsx");
    const webHint = /SHARE_RETIREMENT_HINT = "([^"]+)"/.exec(share)?.[1];
    expect(webHint).toBeDefined();
    expect(m.HOUSEHOLD_SHARING.hint.startsWith(`${webHint} `)).toBe(true);
  });
});
