import { PLAN_A_CHANGE } from "@flump/copy/planAChange";
import { PLANS_PHONE } from "../../copy/plans";
import type { PlanNameFormProps } from "./PlanNameForm";

const noop = () => undefined;
const props = { title: PLAN_A_CHANGE.save, initialName: "", onSave: noop, onCancel: noop };

export const planNameFormStates = {
  empty: props,
  saving: { ...props, initialName: "New sofa", saving: true },
  atLimit: { ...props, initialName: "New sofa", atLimit: PLAN_A_CHANGE.atLimit(1) },
  failed: { ...props, initialName: "New sofa", error: PLANS_PHONE.saveFailed },
  offline: { ...props, initialName: "New sofa", offline: true },
} satisfies Record<string, PlanNameFormProps>;
