import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import type { MoveHomeDraft, PickedLine } from "@flump/finance-engine/plans";
import type { PlanMoveHomeProps } from "./PlanMoveHome";

const noop = () => undefined;
const RENT: PickedLine = {
  ref: { entryId: "77777777-7777-4777-8777-777777777723" },
  name: "Rent",
};
const START: MoveHomeDraft = {
  starter: "moveHome",
  month: "2027-03",
  lines: [],
  way: null,
  rent: null,
  deposit: null,
  price: null,
  ukTax: true,
  place: null,
  firstTime: null,
  tax: null,
  payBy: null,
  payment: null,
  rate: null,
  years: null,
  costs: null,
  sale: null,
  councilTax: null,
  energy: null,
};
const BUY: MoveHomeDraft = {
  ...START,
  way: "buy",
  price: 300_000,
  deposit: 30_000,
  place: "ENGLAND_NI",
  firstTime: false,
  payBy: "rate",
  rate: 4.5,
  years: 25,
  costs: 3000,
};
const form = { errorOf: () => null, onTyped: noop, testID: "move" };
const props = { draft: START, offered: [RENT], form, hasNotice: false, onDraft: noop };

export const planMoveHomeStates = {
  start: props,
  rent: { ...props, draft: { ...START, way: "rent", rent: 1100, deposit: 1300, costs: 400 } },
  buy: { ...props, draft: BUY },
  underAResult: { ...props, draft: BUY, hasNotice: true },
  wholePrice: {
    ...props,
    draft: { ...BUY, deposit: 300_000, payBy: null, rate: null, years: null },
  },
  abroad: { ...props, draft: { ...BUY, ukTax: false, place: null, firstTime: null, tax: 9000 } },
  wrong: {
    ...props,
    draft: { ...START, way: "buy", place: "SCOTLAND", payBy: "rate" },
    form: { ...form, errorOf: (field) => PLAN_FORM_PROBLEM[field] },
  },
} satisfies Record<string, PlanMoveHomeProps>;
