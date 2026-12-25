import { emptyPlanDraft, planDraftOnSaved, planPay } from "@flump/finance-engine/plans";
import type {
  HaveChildDraft,
  PayPage,
  PickedLine,
  PlanDraftField,
  PlanStarterDraft,
} from "@flump/finance-engine/plans";
import { useState } from "react";
import type { FC } from "react";
import { PlanHaveChild } from "./PlanHaveChild";

const TODAY = new Date("2027-01-15T12:00:00Z");

const PROFILE: Parameters<typeof planPay>[0] = {
  annualSalary: 31_200,
  employmentType: "employed",
  isSalarySacrifice: false,
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 0,
};

export const CHILD_PAY = planPay(PROFILE, TODAY);
export const CHILD_PAY_NO_REGION = planPay({ ...PROFILE, taxRegion: null }, TODAY);
export const CHILD_PAY_ABROAD = planPay({ country: "IE" }, TODAY);

const MY_PAY = { ref: { entryId: "mine" }, name: "Pay" };
const SECOND_PAY = { ref: { entryId: "second" }, name: "Sam's pay" };

const isChild = (draft: PlanStarterDraft): draft is HaveChildDraft => draft.starter === "haveChild";

const line = (id: string, joint: boolean) => ({
  id,
  name: id,
  category: "income",
  amount: 2000,
  frequency: "monthly",
  isIncome: true,
  isEssential: true,
  ownership: joint ? "joint" : "sole",
});

export function openedChildDraft(pay: PayPage): HaveChildDraft {
  const draft = emptyPlanDraft("haveChild", pay);
  if (!isChild(draft)) {
    throw new Error("The wrong form opened.");
  }
  return draft;
}

export const TypedChild: FC<{
  start: HaveChildDraft;
  pay: PayPage;
  joint?: string;
  offered?: ReadonlyArray<PickedLine>;
  wrong?: ReadonlyArray<PlanDraftField>;
  onLatest?: (draft: HaveChildDraft) => void;
}> = ({ start, pay, joint, offered = [MY_PAY, SECOND_PAY], wrong = [], onLatest }) => {
  const [typed, setTyped] = useState<PlanStarterDraft>(start);
  const lines = [MY_PAY, SECOND_PAY].map(({ ref: { entryId } }) =>
    line(entryId, entryId === joint),
  );
  const draft = planDraftOnSaved(typed, pay, lines);
  return isChild(draft) ? (
    <PlanHaveChild
      draft={draft}
      hasNotice={false}
      offered={offered}
      pay={pay}
      thisMonth="2027-01"
      wrong={wrong}
      onDraft={(next) => {
        setTyped(next);
        const worked = planDraftOnSaved(next, pay, lines);
        if (isChild(worked)) {
          onLatest?.(worked);
        }
      }}
    />
  ) : null;
};
