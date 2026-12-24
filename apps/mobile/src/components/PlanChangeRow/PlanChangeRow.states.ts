import { PLAN_A_CHANGE, PLAN_USE } from "@flump/copy/planAChange";
import type { PlanChange } from "@flump/finance-engine/plans";
import type { PlanChangeRowProps } from "./PlanChangeRow";

const noop = () => undefined;

const RENT: PlanChange = {
  id: "77777777-7777-4777-8777-777777777731",
  kind: "amount",
  line: { entryId: "77777777-7777-4777-8777-777777777732" },
  lineName: "Rent",
  to: { amount: 1050, frequency: "monthly" },
  fromMonth: "2027-06",
  toMonth: null,
};
const PAY: PlanChange = {
  id: "77777777-7777-4777-8777-777777777733",
  kind: "amount",
  line: { link: "take_home" },
  lineName: "Take-home pay",
  to: { percent: 10 },
  fromMonth: "2027-06",
  toMonth: "2027-09",
};

const actions = { onEdit: noop, onRemove: noop };

export const planChangeRowStates = {
  usable: { change: RENT, onUse: noop, ...actions },
  offline: { change: RENT, onUse: noop, useDisabled: true, ...actions },
  elsewhere: {
    change: PAY,
    note: PLAN_USE.elsewhere.take_home,
    link: { label: PLAN_USE.goTo.take_home, onPress: noop },
    ...actions,
  },
  gone: {
    change: RENT,
    note: PLAN_USE.gone,
    link: { label: PLAN_A_CHANGE.goToBudget, onPress: noop },
    ...actions,
  },
  outside: { change: RENT, note: PLAN_USE.outside, divided: true, ...actions },
} satisfies Record<string, PlanChangeRowProps>;
