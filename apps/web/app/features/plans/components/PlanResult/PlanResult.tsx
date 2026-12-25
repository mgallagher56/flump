import {
  coverWords,
  differenceWords,
  endBalanceWords,
  lowestBalanceWords,
  PLAN_RESULT as COPY,
  shortMonthsWords,
} from "@flump/copy/planAChange";
import { breathingRoomValue } from "@flump/finance-engine/budget";
import type { PlanSide } from "@flump/finance-engine/plans";
import { formatCurrency } from "@flump/format";
import { CalendarDays } from "@flump/icons/web";
import {
  Card,
  CollapsibleSection,
  Heading,
  LiveRegion,
  Money,
  ProjectionNotice,
  StatusBadge,
} from "@repo/ui";
import type { FC, ReactNode } from "react";
import type { PlanOutcome } from "../../planBasis";
import { PlanMonths } from "../PlanMonths/PlanMonths";
import { planResultRecipe } from "./PlanResult.styles";

interface SideProps {
  id: "yours" | "with-plan";
  badge: string;
  title: string;
  side: PlanSide | null;
  yours?: PlanSide | null;
  breathingRoom?: number | null;
}

const orNotSet = (words: ReactNode): ReactNode => words ?? <Money size="md" value={null} />;

const Side: FC<SideProps> = ({ id, badge, title, side, yours, breathingRoom }) => {
  const classes = planResultRecipe();
  const difference = (key: "leftOver" | "setAside") => {
    const from = yours?.[key];
    const to = side?.[key];
    return from == null || to == null ? null : (
      <span className={classes.detail}>{differenceWords(from, to)}</span>
    );
  };
  const rows: Array<{ term: string; value: ReactNode }> = [
    {
      term: COPY.leftOver,
      value: (
        <>
          <Money size="md" value={side?.leftOver} />
          {difference("leftOver")}
        </>
      ),
    },
    {
      term: COPY.shortMonths,
      value: orNotSet(side && side.leftOver !== null ? shortMonthsWords(side.shortMonths) : null),
    },
    {
      term: COPY.setAside,
      value: (
        <>
          <Money size="md" value={side?.setAside} />
          {difference("setAside")}
        </>
      ),
    },
    {
      term: COPY.savingsBalance,
      value: orNotSet(
        side?.balance ? (
          <>
            <span className={classes.sentence}>{lowestBalanceWords(side.balance)}</span>
            <span className={classes.sentence}>{endBalanceWords(side.balance)}</span>
          </>
        ) : null,
      ),
    },
    ...(breathingRoom === undefined
      ? []
      : [
          {
            term: COPY.breathingRoom,
            value: orNotSet(breathingRoom === null ? null : breathingRoomValue(breathingRoom)),
          },
        ]),
  ];
  return (
    <Card
      as="section"
      aria-labelledby={`plan-${id}-heading`}
      className={classes.side}
      data-testid={`plan-${id}`}
      grain="standard"
      id={`plan-${id}`}
    >
      <div className={classes.head}>
        <StatusBadge>{badge}</StatusBadge>
        <Heading as="h3" id={`plan-${id}-heading`} size="sm">
          {title}
        </Heading>
      </div>
      <dl className={classes.list}>
        {rows.map(({ term, value }) => (
          <div className={classes.row} key={term}>
            <dt className={classes.term}>{term}</dt>
            <dd className={classes.value}>{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
};

export interface PlanResultProps {
  outcome: PlanOutcome;
}

export const PlanResult: FC<PlanResultProps> = ({ outcome }) => {
  const { comparison, breathingRoom, stopsIncome } = outcome;
  const classes = planResultRecipe();
  const [next] = comparison.periods;
  const yours = next.sides?.yours ?? null;
  const withPlan = next.sides?.withPlan ?? null;
  const leftOver = withPlan?.leftOver ?? null;
  return (
    <div className={classes.root} data-testid="plan-result" id="plan-result">
      <Heading as="h2" size="md">
        {COPY.periods[0]}
      </Heading>
      <div className={classes.sides}>
        <Side
          badge={COPY.estimate}
          id="yours"
          side={yours}
          title={COPY.yours}
          {...(stopsIncome ? {} : { breathingRoom: breathingRoom.yours })}
        />
        <Side
          badge={COPY.illustration}
          id="with-plan"
          side={withPlan}
          title={COPY.withPlan}
          yours={yours}
          {...(stopsIncome ? {} : { breathingRoom: breathingRoom.withPlan })}
        />
      </div>
      <LiveRegion
        announceInitial
        visuallyHidden
        message={`${COPY.illustration}. ${COPY.withPlan}. ${COPY.leftOver}: ${leftOver === null ? COPY.notSet : formatCurrency(leftOver)}.`}
      />
      <ProjectionNotice />
      <div className={classes.basis}>
        <p>{COPY.balanceBasis}</p>
        <p>{COPY.childrenOut}</p>
        <p>{COPY.linkedBasis}</p>
      </div>
      {stopsIncome ? (
        <Card className={classes.cover} data-testid="plan-cover" grain="standard" id="plan-cover">
          <StatusBadge>{COPY.illustration}</StatusBadge>
          {withPlan?.cover ? (
            coverWords(withPlan.cover).map((line) => <p key={line}>{line}</p>)
          ) : (
            <p>
              {COPY.savingsBalance}: {COPY.notSet}
            </p>
          )}
        </Card>
      ) : null}
      <CollapsibleSection
        domain="budget"
        icon={CalendarDays}
        id="plan-months"
        title={COPY.monthByMonth}
      >
        <PlanMonths periods={comparison.periods} />
      </CollapsibleSection>
    </div>
  );
};
