import type { PlanDto } from "@flump/api-contract";
import {
  NEXT_YEARS as COPY,
  NEXT_YEARS_BASIS,
  nextYearsNotes,
  nextYearsRowDate,
  nextYearsRowWords,
} from "@flump/copy/nextFewYears";
import { NEXT_YEARS_AREAS, selectNextFewYears } from "@flump/finance-engine/plans";
import type { NextYearsFacts, NextYearsKind, NextYearsRow } from "@flump/finance-engine/plans";
import { Calendar } from "@flump/icons/web";
import {
  controlProps,
  EmptyState,
  FormField,
  Heading,
  Icon,
  InlineAlert,
  PageSection,
  Select,
  StatusBadge,
} from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { PLUS_PAGE_PATH } from "~/features/plus/plusCopy";
import { usePlusOn } from "~/features/plus/usePlusOn";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { isFeatureOn } from "~/utils/rollout";
import { planChangesOf } from "../../planDrafts";
import { planPath } from "../../plans";
import { nextFewYears } from "./NextFewYears.styles";

export interface NextFewYearsProps {
  facts: NextYearsFacts;
  goalsFailed: boolean;
  needsPlus: boolean;
  plans: ReadonlyArray<PlanDto>;
}

const ACCOUNT_PAGE: Partial<Record<NextYearsKind, string>> = {
  goalReached: "/app/savings",
  accountGoalReached: "/app/savings",
  debtPaidOff: "/app/debt",
  mortgagePaidOff: "/app/mortgage",
  fixedRateEnds: "/app/mortgage",
};

export const NextFewYears: FC<NextFewYearsProps> = ({ facts, goalsFailed, needsPlus, plans }) => {
  const classes = nextFewYears();
  const plusOn = usePlusOn();
  return (
    <PageSection
      description={COPY.intro}
      domain="budget"
      icon={Calendar}
      id="next-few-years"
      title={COPY.title}
    >
      <div className={classes.body}>
        {plusOn ? (
          <p className={classes.note}>
            {COPY.plus} {needsPlus ? <Link to={PLUS_PAGE_PATH}>{COPY.plusLink}</Link> : null}
          </p>
        ) : null}
        {needsPlus ? null : <Dates facts={facts} goalsFailed={goalsFailed} plans={plans} />}
      </div>
    </PageSection>
  );
};

const Dates: FC<Omit<NextFewYearsProps, "needsPlus">> = ({ facts, goalsFailed, plans }) => {
  const classes = nextFewYears();
  const features = useRolloutFeatures();
  const [planId, setPlanId] = useState("");
  const withChanges = plans.filter(({ changes }) => changes.length > 0);
  const plan = withChanges.find(({ id }) => id === planId);
  const closed = NEXT_YEARS_AREAS.filter((area) => !isFeatureOn(features, area));
  const list = selectNextFewYears(facts, { planChanges: plan && planChangesOf(plan), closed });
  const isEmpty = list.years.length === 0 && list.later.length === 0;
  const pageOf = (row: NextYearsRow) =>
    plan && row.basis === "plan" ? planPath(plan.id) : (ACCOUNT_PAGE[row.kind] ?? "/app/budget");
  const group = (heading: string, rows: ReadonlyArray<NextYearsRow>, isLater: boolean) => (
    <div className={classes.year} key={heading}>
      <Heading as="h3" id={`next-few-years-${heading.toLowerCase()}`} size="sm">
        {heading}
      </Heading>
      <ul className={classes.list}>
        {rows.map((row) => (
          <li key={`${row.kind} ${row.month} ${Object.values(row.link).join()}`}>
            <Link className={classes.link} to={pageOf(row)}>
              <span className={classes.when}>
                <span className={classes.date}>{nextYearsRowDate(row, isLater)}</span>
                {NEXT_YEARS_BASIS[row.basis] === null ? null : (
                  <>
                    {" "}
                    <StatusBadge>{NEXT_YEARS_BASIS[row.basis]}</StatusBadge>
                  </>
                )}
              </span>{" "}
              <span className={classes.words}>{nextYearsRowWords(row)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <>
      {withChanges.length > 0 ? (
        <FormField id="next-few-years-plan" label={COPY.showPlan}>
          {(field) => (
            <Select
              {...controlProps(field)}
              options={[
                { value: "", label: COPY.noPlan },
                ...withChanges.map(({ id, name }) => ({ value: id, label: name })),
              ]}
              value={plan ? planId : ""}
              onChange={(event) => setPlanId(event.target.value)}
            />
          )}
        </FormField>
      ) : null}
      {goalsFailed && !closed.includes("savingsGoals") ? (
        <InlineAlert tone="info">{COPY.goalsFailed}</InlineAlert>
      ) : null}
      {isEmpty ? (
        <EmptyState
          description={COPY.empty}
          headingLevel="h3"
          icon={<Icon icon={Calendar} size="lg" />}
          id="next-few-years-empty"
          title={COPY.emptyTitle}
          tone="card"
        />
      ) : (
        <>
          {list.years.map(({ year, rows }) => group(String(year), rows, false))}
          {list.later.length > 0 ? group(COPY.later, list.later, true) : null}
          <div className={classes.notes}>
            <Heading as="h3" size="sm">
              {COPY.assumptions}
            </Heading>
            {nextYearsNotes(list).map((note) => (
              <p className={classes.note} key={note}>
                {note}
              </p>
            ))}
          </div>
        </>
      )}
    </>
  );
};
