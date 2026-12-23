import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { Button, Card, PageBody, PageHeader } from "@repo/ui";
import type { FC } from "react";
import { AI_SET_UP_ROUTE } from "~/features/intro/introRoutes";
import type { PlusPollStatus } from "~/features/plus/useEntitlementPoll";
import { usePlusOn } from "~/features/plus/usePlusOn";
import { PLAN_SETTINGS_PATH } from "~/features/sign-in/returnPaths";
import { returnActions, returnCard, returnText } from "./PlusReturn.styles";

/** What the page says in each state. Calm in all three: a late payment is normal. */
const RETURN_COPY: Readonly<Record<PlusPollStatus, { title: string; text: string }>> = {
  checking: {
    title: "Confirming your payment",
    text: "This usually takes a few seconds.",
  },
  plus: {
    title: "You have Flump Plus",
    text: "Plus is on for your account.",
  },
  timeout: {
    title: "Confirming your payment",
    text: "Your payment can take a few minutes to confirm. You can check your plan in Settings later.",
  },
};

export interface PlusReturnProps {
  /** Where the check is: still reading, Plus found, or stopped after 30 seconds. */
  status: PlusPollStatus;
  carriesOn?: boolean;
}

/**
 * Where Stripe Checkout sends people back: waits for the payment to show as Flump Plus, then says
 * so. Nothing while the `plus` area is off.
 */
export const PlusReturn: FC<PlusReturnProps> = ({ status, carriesOn = false }) => {
  const plusOn = usePlusOn();
  if (!plusOn) {
    return null;
  }
  const copy = RETURN_COPY[status];
  return (
    <PageBody>
      <PageHeader title={copy.title} />
      <Card grain="standard" className={returnCard()}>
        {/* <output> is a live region (role status): the change of state is read out. */}
        <output className={returnText()} data-testid="plus-return-status" id="plus-return-status">
          {copy.text}
        </output>
        {/* Links from the start: nobody has to wait here for the payment to show. */}
        <div className={returnActions()}>
          <Button asChild size="sm" variant={status === "plus" ? "primary" : "outline"}>
            {carriesOn && status === "plus" ? (
              <a href={AI_SET_UP_ROUTE}>{AI_SET_UP.carryOn}</a>
            ) : (
              <a href="/app">Go to Home</a>
            )}
          </Button>
          <Button asChild size="sm" variant="outline">
            <a href={PLAN_SETTINGS_PATH}>Go to Settings</a>
          </Button>
        </div>
      </Card>
    </PageBody>
  );
};
