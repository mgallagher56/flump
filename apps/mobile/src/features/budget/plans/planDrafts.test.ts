import { emptyPlanDraft, planDraftOf, planFormProblems } from "@flump/finance-engine/plans";
import type { PlanChange, YearPlanFacts } from "@flump/finance-engine/plans";
import { draftChanges, planLineChoices, withSentLines } from "./planDrafts";

const THIS_MONTH = "2026-11";
const ID = "77777777-7777-4777-8777-777777777731";
const RENT = { line: { entryId: ID }, lineName: "Rent" };
const months = (fromMonth: string, toMonth: string | null) => ({ fromMonth, toMonth });
const ADDED: PlanChange = {
  id: "a",
  kind: "add",
  name: "Nursery",
  category: "childcare",
  isIncome: false,
  isEssential: true,
  amount: 600,
  frequency: "monthly",
  startMonth: "2027-01",
  endMonth: "2027-09",
};
const BEGUN: PlanChange = { id: "f", kind: "stop", ...RENT, ...months("2026-08", null) };
const saved: ReadonlyArray<[string, PlanChange]> = [
  ["an added line", ADDED],
  ["a line paid once", { ...ADDED, endMonth: "2027-01" }],
  ["a yearly line with no end", { ...ADDED, frequency: "annual", endMonth: null }],
  [
    "a new amount",
    {
      id: "b",
      kind: "amount",
      ...RENT,
      to: { amount: 250, frequency: "weekly" },
      ...months("2027-01", null),
    },
  ],
  [
    "a percentage",
    { id: "c", kind: "amount", ...RENT, to: { percent: 5 }, ...months("2027-01", "2027-06") },
  ],
  ["a stop", { id: "d", kind: "stop", ...RENT, ...months("2027-01", null) }],
  ["a pause", { id: "e", kind: "stop", ...RENT, ...months("2027-01", "2027-03") }],
  ["one that began before this month", BEGUN],
  ["one that is over", { id: "g", kind: "stop", ...RENT, ...months("2026-08", "2026-10") }],
  [
    "one that runs past the two years",
    { id: "h", kind: "stop", ...RENT, ...months("2027-01", "2029-01") },
  ],
  ["an added line that began before this month", { ...ADDED, startMonth: "2026-08" }],
];

const never = () => {
  throw new Error("an edited change keeps its id");
};

it("leaves lines not sent yet out of Plan next year", () => {
  const line = { category: "bills", name: "Energy", amount: 90, frequency: "monthly" };
  const sent = { ...line, id: ID, isIncome: false, isEssential: true };
  const facts = { thisMonth: THIS_MONTH, savings: null, lines: [sent, { ...sent, id: "local-1" }] };
  expect(withSentLines(facts).lines).toEqual([sent]);
});

describe("a saved change opened to edit", () => {
  it.each(saved)("comes back the same when nothing is typed: %s", (_name, change) => {
    const context = { thisMonth: THIS_MONTH, editing: change };
    expect(planFormProblems(planDraftOf(change), context)).toEqual([]);
    expect(draftChanges(planDraftOf(change), context, never)).toEqual([change]);
  });

  it("takes no month before this one, or past the two years, that was not saved", () => {
    const context = { thisMonth: THIS_MONTH, editing: BEGUN };
    const draft = {
      starter: "stopLine",
      line: { ref: RENT.line, name: "Rent" },
      from: "2026-08",
      to: null,
    } as const;
    expect(planFormProblems({ ...draft, from: "2026-09" }, context)).toEqual(["from"]);
    expect(planFormProblems({ ...draft, to: "2029-01" }, context)).toEqual(["to"]);
    expect(planFormProblems({ ...draft, to: "2026-07" }, context)).toEqual(["to"]);
  });
});

const line = (id: string, over: Partial<YearPlanFacts["lines"][number]> = {}) => ({
  id,
  name: "Rent",
  amount: 100,
  category: "housing",
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ...over,
});
const uuid = (n: number) => `77777777-7777-4777-8777-77777777780${n}`;

describe("planLineChoices", () => {
  const choices = planLineChoices({
    lines: [
      line(uuid(1), { name: "Pay", category: "income", isIncome: true }),
      line(uuid(2), { ownership: "joint" }),
      line(uuid(3), { name: "Savings", category: "savings" }),
      line(uuid(4), { name: "Ended", endMonth: "2026-10" }),
      line("local-1", { name: "Added offline" }),
      line(uuid(5), { name: "", category: "bills", frequency: "annual" }),
    ],
    savings: 0,
    thisMonth: THIS_MONTH,
  });

  it("offers the saved lines still running, by what they are", () => {
    expect(choices.income.map(({ name }) => name)).toEqual(["Pay"]);
    expect(choices.spending.map(({ name }) => name)).toEqual(["Rent", "Bills"]);
    expect(choices.all.map(({ name }) => name)).toEqual(["Pay", "Rent", "Savings", "Bills"]);
  });

  it("says which are joint and how often each is paid", () => {
    expect(choices.spending).toEqual([
      expect.objectContaining({ joint: true, frequency: "monthly" }),
      expect.objectContaining({ joint: false, frequency: "annual" }),
    ]);
  });
});

it("a new draft suggests no figure and no month", () => {
  expect(emptyPlanDraft("costUp", null)).toMatchObject({ value: null, from: null, to: null });
});
