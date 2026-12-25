import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import type { PickedLine, SelfEmployedDraft } from "@flump/finance-engine/plans";
import type { PlanSelfEmployedProps } from "./PlanSelfEmployed";

const noop = () => undefined;
const PAY: PickedLine = { ref: { link: "take_home" }, name: "Take-home pay" };
const START: SelfEmployedDraft = {
  starter: "selfEmployed",
  month: null,
  lines: [],
  by: null,
  profit: null,
  firstMonths: {},
  profitAfter: null,
  jobFirst: null,
  jobLater: null,
  taxTaken: null,
  rates: { taxYear: "2026/27", region: "ENGLAND_NI_WALES", isRegionAssumed: false },
};
const WORKED: SelfEmployedDraft = {
  ...START,
  month: "2027-01",
  lines: [PAY],
  by: "same",
  profit: 3000,
  jobFirst: 27_000,
  jobLater: 0,
};
const form = { errorOf: () => null, onTyped: noop, testID: "work" };
const props = {
  draft: START,
  offered: [PAY],
  thisMonth: "2027-01",
  form,
  hasNotice: false,
  onDraft: noop,
};

export const planSelfEmployedStates = {
  start: props,
  worked: { ...props, draft: WORKED },
  underAResult: { ...props, draft: WORKED, hasNotice: true },
  months: { ...props, draft: { ...START, month: "2027-02", by: "months" } },
  notPublished: {
    ...props,
    draft: {
      ...START,
      rates: { taxYear: "2027/28", region: "SCOTLAND", isRegionAssumed: false },
    },
  },
  wrong: {
    ...props,
    draft: { ...START, month: "2027-02", by: "months" },
    form: { ...form, errorOf: (field) => PLAN_FORM_PROBLEM[field] },
  },
} satisfies Record<string, PlanSelfEmployedProps>;
