import type { ArrivingCounts } from "@flump/api-contract";
import { AI_SET_UP } from "@flump/copy/aiSetUp";
import type { AiSetUpApp } from "@flump/copy/aiSetUp";
import { Button, LiveRegion, OrbImage } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { AiSetUpFrame } from "../AiSetUpFrame/AiSetUpFrame";
import type { AiSetUpScreenProps } from "../AiSetUpFrame/AiSetUpFrame";
import { panelTitle } from "../MessageCard/MessageCard.styles";
import { figuresArriving } from "./FiguresArriving.styles";

export interface FiguresArrivingProps extends AiSetUpScreenProps {
  app: AiSetUpApp | null;
  name: string;
  counts: ArrivingCounts;
  isReady: boolean;
  waiting: ReactNode;
  onCheck: () => void;
}

const COPY = AI_SET_UP.arriving;
const whole = new Intl.NumberFormat("en-GB");

export const FiguresArriving: FC<FiguresArrivingProps> = ({
  app,
  name,
  counts,
  isReady,
  waiting,
  onCheck,
  ...frame
}) => {
  const classes = figuresArriving();
  const rows = [
    { term: COPY.accounts, count: counts.accounts },
    { term: COPY.balances, count: counts.balances },
    { term: COPY.budgetLines, count: counts.budgetLines },
    { term: COPY.other, count: counts.other },
  ].filter(({ term, count }) => count > 0 || (!isReady && term !== COPY.other));

  return (
    <AiSetUpFrame
      {...frame}
      action={
        <div className={classes.actions}>
          {app?.url && !isReady ? (
            <Button asChild variant="outline">
              <a href={app.url} rel="noopener noreferrer" target="_blank">
                {AI_SET_UP.connect.open(name)}
              </a>
            </Button>
          ) : null}
          <Button
            data-testid="ai-set-up-check"
            disabled={!isReady}
            id="ai-set-up-check"
            onClick={onCheck}
            type="button"
          >
            {COPY.check}
          </Button>
        </div>
      }
      description={isReady ? COPY.ready : COPY.line(name)}
      title={isReady ? AI_SET_UP.check.title : COPY.title}
    >
      <LiveRegion message={isReady ? COPY.ready : COPY.waiting} visuallyHidden />
      <div className={classes.scene}>
        <OrbImage className={classes.teal} emphasis="still" size={230} tone="teal" />
        <OrbImage className={classes.sky} emphasis="still" size={96} tone="sky" />
        <OrbImage className={classes.violet} emphasis="still" size={70} tone="violet" />
        <OrbImage className={classes.rose} emphasis="still" size={40} tone="rose" />
        <section className={classes.paper}>
          <h2 className={panelTitle()}>{COPY.soFar(name)}</h2>
          <dl className={classes.counts} data-testid="ai-set-up-counts" id="ai-set-up-counts">
            {rows.map(({ term, count }) => (
              <div className={classes.row} key={term}>
                <dt className={classes.quiet}>{term}</dt>
                <dd className={count > 0 ? classes.count : classes.quiet}>
                  {count > 0 ? whole.format(count) : COPY.toCome}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      {waiting}
    </AiSetUpFrame>
  );
};
