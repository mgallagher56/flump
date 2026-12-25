import { PLAN_FORM } from "@flump/copy/planAChange";
import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import type { PickedLine } from "@flump/finance-engine/plans";
import type { PlanLineChoicesProps } from "./PlanLineChoices";

const PAY: PickedLine = { ref: { link: "take_home" }, name: "Take-home pay" };
const LODGER: PickedLine = {
  ref: { entryId: "77777777-7777-4777-8777-777777777721" },
  name: "Lodger",
};
const props = {
  label: PLAN_FORM.incomeLines,
  offered: [PAY, LODGER],
  picked: [],
  onPick: () => undefined,
  testID: "plan-lines",
};

export const planLineChoicesStates = {
  nonePicked: props,
  onePicked: { ...props, picked: [LODGER] },
  wrong: { ...props, error: PLAN_FORM_PROBLEM.line },
} satisfies Record<string, PlanLineChoicesProps>;
