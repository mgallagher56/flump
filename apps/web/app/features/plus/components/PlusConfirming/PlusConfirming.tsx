import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { PLAN_ACTION } from "@flump/copy/plan";
import { Button, InlineAlert } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { useRevalidator } from "react-router";
import { focusOnMount } from "~/features/imports/focusOnMount";
import { useBillingSession } from "~/features/plus/useBillingSession";
import { PORTAL_FAILED } from "../PlanSection/PlanSection";
import { actions, plusConfirming } from "./PlusConfirming.styles";

const COPY = AI_SET_UP.before;

export const PlusConfirming: FC = () => {
  const { revalidate } = useRevalidator();
  const portal = useBillingSession();
  const [isChecking, setIsChecking] = useState(false);
  const checkAgain = async () => {
    setIsChecking(true);
    await revalidate();
    setIsChecking(false);
  };
  return (
    <div
      className={plusConfirming()}
      data-testid="plus-confirming"
      id="plus-confirming"
      ref={focusOnMount}
      tabIndex={-1}
    >
      <InlineAlert
        action={
          <div className={actions()}>
            <Button
              data-testid="plus-check-again"
              id="plus-check-again"
              onClick={() => void checkAgain()}
              pending={isChecking}
              size="sm"
              type="button"
              variant="outline"
            >
              {COPY.checkAgain}
            </Button>
            <Button
              data-testid="plus-confirming-manage"
              id="plus-confirming-manage"
              onClick={() => portal.start("portal")}
              pending={portal.pending}
              size="sm"
              type="button"
              variant="ghost"
            >
              {PLAN_ACTION.manageSubscription}
            </Button>
          </div>
        }
        tone="info"
      >
        <span>{COPY.confirming}</span> <span>{COPY.notComing}</span>
      </InlineAlert>
      {portal.outcome === null ? null : (
        <InlineAlert data-testid="plus-confirming-error" id="plus-confirming-error" tone="danger">
          {PORTAL_FAILED}
        </InlineAlert>
      )}
    </div>
  );
};
