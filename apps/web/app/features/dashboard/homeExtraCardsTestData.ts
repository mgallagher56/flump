import { homeAccountCardWords, homeExtraCardWords } from "@flump/copy/homeExtraCards";
import type { HomeExtraCardWords } from "@flump/copy/homeExtraCards";
import type { HomeExtraCardFigures } from "@flump/finance-engine/home-extra-cards";
import type { HomeExtraCardView } from "./homeExtraCards";

const FIGURES: ReadonlyArray<HomeExtraCardFigures> = [
  { key: "income", monthly: 2469, salary: 38_400, kept: 0.77 },
  { key: "leftOver", income: 2469, goingOut: 1997, saved: 300, leftOver: 172 },
  {
    key: "billsAhead",
    name: "Car insurance",
    amount: 612,
    month: "2027-02",
    isOneOff: false,
    others: 0,
    opensYearPlan: true,
    months: [
      { month: "2026-12", amount: 0 },
      { month: "2027-01", amount: 0 },
      { month: "2027-02", amount: 612 },
      { month: "2027-03", amount: 153 },
      { month: "2027-04", amount: 0 },
      { month: "2027-05", amount: 0 },
      { month: "2027-06", amount: 240 },
      { month: "2027-07", amount: 0 },
      { month: "2027-08", amount: 0 },
      { month: "2027-09", amount: 89 },
      { month: "2027-10", amount: 0 },
      { month: "2027-11", amount: 410 },
    ],
  },
  {
    key: "goals",
    name: "House deposit",
    saved: 8200,
    target: 12_000,
    percent: 68,
    others: [{ name: "Holiday", percent: 40 }],
  },
  {
    key: "nextDates",
    next: { kind: "selfAssessment", date: "2027-01-31", name: null, change: null, at: 0.1 },
    others: [{ kind: "budgetLine", date: "2027-06", name: "Phone", change: "ends", at: 0.5 }],
  },
  { key: "breathingRoom", months: 2.9, target: 4, covered: 0.72 },
  { key: "retirementIncome", age: 67, yearly: 23_400, target: 26_000, isAfterTax: true },
  { key: "workLog", waiting: 1180, unpaidInvoices: 2, notBilled: 420, hoursThisMonth: 31.5 },
  { key: "taxPot", bill: 840, dueDate: "2027-01-31", setAside: 520 },
  {
    key: "groupExpenses",
    currency: "GBP",
    owed: 64.5,
    owes: 0,
    groups: [
      { name: "Lisbon trip", balance: 52 },
      { name: "Flat 4", balance: 12.5 },
    ],
    leavesOutCurrency: false,
  },
  { key: "allowances", used: 2580, allowance: 20_000, taxYear: "2026/27" },
  { key: "savedPlan", id: "plan", name: "four-day week", withPlan: 41, yours: 172 },
  { key: "business", name: "Acme", aYear: 180, aMonth: 15, costs: 2, owedBack: 25 },
];

const viewOf = (
  item: string,
  card: HomeExtraCardView["card"],
  { link, ...words }: HomeExtraCardWords,
): HomeExtraCardView => ({ ...words, item, card, link: { to: "/app", label: link.label } });

/** Every card a person can add, worded from example figures, and one that follows an account. */
export const EXTRA_CARD_VIEWS: ReadonlyArray<HomeExtraCardView> = [
  ...FIGURES.map((figures) => viewOf(figures.key, figures.key, homeExtraCardWords(figures))),
  viewOf(
    "account:easy",
    "account",
    homeAccountCardWords({
      key: "account",
      accountId: "easy",
      name: "Easy access",
      balance: 4280,
      owed: false,
      months: [
        { month: "2026-08", value: 3600 },
        { month: "2026-09", value: 3750 },
        { month: "2026-10", value: 3700 },
        { month: "2026-11", value: 4160 },
        { month: "2026-12", value: 4280 },
      ],
      hasHistory: true,
    }),
  ),
];

export const extraCardView = (card: HomeExtraCardView["card"]): HomeExtraCardView => {
  const view = EXTRA_CARD_VIEWS.find((each) => each.card === card);
  if (!view) {
    throw new Error(`No example of ${card}`);
  }
  return view;
};
