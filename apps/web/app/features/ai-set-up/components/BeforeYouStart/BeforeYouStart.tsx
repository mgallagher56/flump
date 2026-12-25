import type { BillingPlan } from "@flump/api-contract";
import { BILLING_PLANS } from "@flump/api-contract";
import { AI_SET_UP } from "@flump/copy/aiSetUp";
import type { AiSetUpApp } from "@flump/copy/aiSetUp";
import { Card } from "@repo/ui";
import type { FC } from "react";
import type { BillingOutcome } from "~/features/plus/billing";
import { CHECKOUT_FAILED, PlusOrder } from "~/features/plus/components/PlusOrder/PlusOrder";
import { PLUS_KEY_TERMS, PLUS_TICK_LABEL } from "~/features/plus/plusKeyTerms";
import { AiSetUpFrame, NextAction } from "../AiSetUpFrame/AiSetUpFrame";
import type { AiSetUpScreenProps } from "../AiSetUpFrame/AiSetUpFrame";
import { column, smallPrint, tickList, twoColumns } from "../AiSetUpFrame/AiSetUpFrame.styles";
import { QuestionsHint } from "../QuestionsHint/QuestionsHint";
import { FilePath } from "../SetUpPictures/SetUpPictures";
import { TickLine } from "../TickLine/TickLine";
import { cardTitle, priceCard } from "./BeforeYouStart.styles";

export interface BeforeYouStartProps extends AiSetUpScreenProps {
  app: AiSetUpApp;
  hasPlus: boolean;
  offersQuestions: boolean;
  isBuying: boolean;
  outcome: BillingOutcome | null;
  onBuy: (plan: BillingPlan) => void;
  onNext: () => void;
}

const COPY = AI_SET_UP.before;

export const BeforeYouStart: FC<BeforeYouStartProps> = ({
  app,
  hasPlus,
  offersQuestions,
  isBuying,
  outcome,
  onBuy,
  onNext,
  ...frame
}) => (
  <AiSetUpFrame
    {...frame}
    action={hasPlus ? <NextAction onNext={onNext} /> : undefined}
    title={COPY.title}
  >
    <div className={twoColumns()}>
      <div className={column()}>
        <FilePath app={app.short} />
        <ul className={tickList()} data-testid="ai-set-up-points" id="ai-set-up-points">
          <TickLine>
            <strong>{app.maker.lead}</strong> {app.maker.rest}
          </TickLine>
          {COPY.points(app.short).map((point) => (
            <TickLine key={point}>{point}</TickLine>
          ))}
        </ul>
      </div>
      <div className={column()}>
        <Card as="section" className={priceCard()} grain="standard">
          {hasPlus ? (
            <p className={smallPrint()} data-testid="ai-set-up-has-plus" id="ai-set-up-has-plus">
              {COPY.hasPlus}
            </p>
          ) : (
            <>
              <h2 className={cardTitle()}>{COPY.needsPlus}</h2>
              <p className={smallPrint()}>{COPY.renews}</p>
              <PlusOrder
                button={COPY.buy}
                failed={CHECKOUT_FAILED}
                onContinue={onBuy}
                outcome={outcome}
                pending={isBuying}
                people={1}
                plans={BILLING_PLANS}
                terms={PLUS_KEY_TERMS}
                tickLabel={PLUS_TICK_LABEL}
              />
            </>
          )}
        </Card>
        {offersQuestions ? <QuestionsHint title={COPY.ratherNot} /> : null}
      </div>
    </div>
  </AiSetUpFrame>
);
