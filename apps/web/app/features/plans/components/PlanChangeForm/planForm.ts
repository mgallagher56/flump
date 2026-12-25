import {
  emptyPlanDraft,
  planDraftOf,
  planDraftOnSaved,
  planFormChanges,
} from "@flump/finance-engine/plans";
import { PlanChangeForm } from "./PlanChangeForm";

export const planForm = {
  ChangeForm: PlanChangeForm,
  empty: emptyPlanDraft,
  editing: planDraftOf,
  onSaved: planDraftOnSaved,
  changes: planFormChanges,
};
