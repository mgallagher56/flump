import { describe, expect, it } from "vite-plus/test";
import { selectPayPage } from "./pay-page.js";
import { emptyPlanDraft, planDraftOnSaved } from "./plan-drafts.js";
import {
  newPayBeforeTax,
  newPayEstimate,
  newPayProblems,
  withNewPay,
  withPayLine,
} from "./plan-new-pay.js";
import type { NewPayDraft } from "./plan-new-pay.js";
import { planDraftChanges, planDraftProblems } from "./plan-starters.js";
import { CHILD_WORDS } from "./testing/childWords.js";
import { MOVE_WORDS } from "./testing/moveWords.js";
import { SELF_EMPLOYED_WORDS } from "./testing/selfEmployedWords.js";

const PROFILE = {
  taxRegion: "ENGLAND" as const,
  employmentType: "employed" as const,
  studentLoanPlans: [],
  pensionPercent: 0,
  isSalarySacrifice: false,
};
const page = selectPayPage({ profile: PROFILE, annualSalary: 36_000, taxYear: "2026/27" });
const PAY = { ref: { link: "take_home" as const }, name: "Take-home pay" };

const open = (from = page): NewPayDraft => {
  const draft = emptyPlanDraft("newPay", from);
  if (draft.starter !== "newPay") {
    throw new Error("The wrong form opened.");
  }
  return draft;
};
const onHours = (hoursNow: number | null, hoursNew: number | null) =>
  withNewPay(page, { ...open(), line: PAY, by: "hours", hoursNow, hoursNew, from: "2027-03" });

describe("new hours or a new job", () => {
  it("opens with nothing picked or typed", () => {
    expect(open()).toEqual({
      starter: "newPay",
      line: null,
      joint: false,
      worksOut: true,
      by: null,
      hoursNow: null,
      hoursNew: null,
      salary: null,
      amount: null,
      from: null,
      to: null,
    });
    expect(planDraftProblems(open(), "2027-01")).toEqual(["line", "newPayBy", "from"]);
  });

  it("scales the saved pay by the hours and works out the take-home", () => {
    const draft = onHours(37.5, 30);
    const estimate = newPayEstimate(page, draft);
    // 36,000 x 30 / 37.5 = 28,800.
    expect(estimate?.salary).toBe(28_800);
    // 36,000: tax (36,000 - 12,570) x 20% = 4,686; NI 23,430 x 8% = 1,874.40;
    // 29,439.60 / 12 = 2,453.30.
    expect(estimate?.now.monthly).toBe(2453);
    // 28,800: tax 16,230 x 20% = 3,246; NI 16,230 x 8% = 1,298.40; 24,255.60 / 12 = 2,021.30.
    expect(estimate?.next.monthly).toBe(2021);
    expect(draft.amount).toBe(2021);
    expect(
      planDraftChanges(draft, {
        thisMonth: "2027-01",
        newId: () => "id1",
        words: {
          firstPayment: (name) => name,
          monthlyPayments: (name) => name,
          stillIn: "",
          ...MOVE_WORDS,
          ...SELF_EMPLOYED_WORDS,
          ...CHILD_WORDS,
          extraMoney: "Extra money",
          lineName: ({ name }) => name,
        },
      }),
    ).toEqual([
      {
        id: "id1",
        kind: "amount",
        line: PAY.ref,
        lineName: "Take-home pay",
        to: { amount: 2021, frequency: "monthly" },
        fromMonth: "2027-03",
        toMonth: null,
      },
    ]);
  });

  it("takes a new salary as typed, up as well as down", () => {
    const draft = withNewPay(page, { ...open(), line: PAY, by: "salary", salary: 40_000 });
    // 40,000: tax 27,430 x 20% = 5,486; NI 27,430 x 8% = 2,194.40; 32,319.60 / 12 = 2,693.30.
    expect(draft.amount).toBe(2693);
    expect(newPayBeforeTax({ ...draft, salary: 0 }, 36_000)).toBeNull();
  });

  it("drops the take-home when a field it came from is cleared", () => {
    expect(withNewPay(page, { ...onHours(37.5, 30), hoursNew: null }).amount).toBeNull();
    expect(newPayProblems(onHours(37.5, null))).toEqual(["hoursNew"]);
    expect(newPayProblems(onHours(0, 169))).toEqual(["hoursNow", "hoursNew"]);
    expect(newPayProblems(onHours(37.5, 168))).toEqual([]);
  });

  it("asks for the whole take-home on a joint line, where one person's pay is only a part", () => {
    const joint = withPayLine(page, onHours(37.5, 30), PAY, true);
    expect(joint).toMatchObject({ worksOut: false, by: null, hoursNew: null, amount: null });
    expect(newPayProblems(joint)).toEqual(["amount"]);
    const own = withPayLine(page, { ...joint, amount: 4000 }, PAY, false);
    expect(own).toMatchObject({ worksOut: true, amount: null });
    expect(newPayProblems(own)).toEqual(["newPayBy"]);
  });

  it("follows the saved pay while the form is open", () => {
    const more = selectPayPage({ profile: PROFILE, annualSalary: 45_000, taxYear: "2026/27" });
    const draft = planDraftOnSaved(onHours(37.5, 30), more, []);
    // 45,000 x 30 / 37.5 = 36,000, which is 2,453.30 a month as above.
    expect(draft).toMatchObject({ amount: 2453 });
  });

  it("notices a line that becomes joint while the form is open", () => {
    const pay = {
      id: "1",
      linked: "take_home" as const,
      name: "Pay",
      category: "income",
      amount: 5000,
      frequency: "monthly",
      isIncome: true,
      isEssential: true,
    };
    const on = (ownership: string) =>
      planDraftOnSaved(onHours(37.5, 30), page, [{ ...pay, ownership }]);
    expect(on("sole")).toMatchObject({ joint: false, amount: 2021 });
    expect(on("joint")).toMatchObject({ joint: true, worksOut: false, amount: null });
  });

  it("keeps an amount already typed when saved pay arrives", () => {
    const typed = { ...open(), worksOut: false, amount: 2100 };
    expect(planDraftOnSaved(typed, page, [])).toEqual(typed);
  });

  it("passes on what the sums took as read or left out", () => {
    expect(newPayEstimate(page, onHours(37.5, 30))?.notes).toEqual([]);
    const unanswered = selectPayPage({
      profile: { ...PROFILE, taxRegion: null, studentLoanPlans: null },
      annualSalary: 36_000,
      taxYear: "2026/27",
    });
    expect(newPayEstimate(unanswered, onHours(37.5, 30))?.notes).toEqual([
      "Assuming England, Wales and Northern Ireland rates.",
      "Assuming no student loan.",
    ]);
  });

  it("asks for the take-home when there is no saved pay to work from", () => {
    const abroad = selectPayPage({
      profile: { ...PROFILE, country: "IE", monthlyTakeHome: 2000 },
      annualSalary: 36_000,
      taxYear: "2026/27",
    });
    const noSalary = selectPayPage({ profile: PROFILE, annualSalary: null, taxYear: "2026/27" });
    expect(planDraftOnSaved(onHours(37.5, 30), noSalary, [])).toEqual({
      ...open(noSalary),
      line: PAY,
      from: "2027-03",
    });
    for (const from of [abroad, noSalary]) {
      const draft = open(from);
      expect(draft.worksOut).toBe(false);
      expect(newPayProblems({ ...draft, line: PAY })).toEqual(["amount"]);
      expect(newPayProblems(withNewPay(from, { ...draft, line: PAY, amount: 0 }))).toEqual([]);
    }
    expect(newPayEstimate(noSalary, { ...open(), by: "salary", salary: 20_000 })).toBeNull();
  });
});
