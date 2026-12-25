import type { PlanDto } from "@flump/api-contract";
import {
  NEXT_YEARS as COPY,
  NEXT_YEARS_BASIS,
  nextYearsNotes,
  nextYearsRowDate,
  nextYearsRowWords,
} from "@flump/copy/nextFewYears";
import { selectNextFewYears } from "@flump/finance-engine/plans";
import type {
  NextYearsArea,
  NextYearsFacts,
  NextYearsKind,
  NextYearsRow,
} from "@flump/finance-engine/plans";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { PLANS_PHONE } from "../../copy/plans";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { EmptyState } from "../EmptyState/EmptyState";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { ListRow } from "../ListRow/ListRow";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { SelectField } from "../SelectField/SelectField";
import { Skeleton } from "../Skeleton/Skeleton";
import { Text } from "../Text/Text";
import { createStyles } from "./NextFewYears.styles";

export type NextYearsPage = "budget" | "savings" | "debt" | "mortgage";

export interface NextFewYearsProps {
  facts: NextYearsFacts | null;
  goalsFailed: boolean;
  closed: ReadonlyArray<NextYearsArea>;
  plusOn: boolean;
  needsPlus: boolean;
  plans: ReadonlyArray<PlanDto>;
  onOpenPage: (page: NextYearsPage) => void;
  onOpenPlan: (id: string) => void;
  onOpenPlus: () => void;
}

const ACCOUNT_PAGE: Partial<Record<NextYearsKind, NextYearsPage>> = {
  goalReached: "savings",
  accountGoalReached: "savings",
  debtPaidOff: "debt",
  mortgagePaidOff: "mortgage",
  fixedRateEnds: "mortgage",
};
const NO_PLAN = "none";

export function NextFewYears({
  facts,
  plusOn,
  needsPlus,
  onOpenPlus,
  ...dates
}: NextFewYearsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID="next-few-years">
      <SectionHeader
        title={COPY.title}
        description={COPY.intro}
        tile={{ name: "calendar-days", tone: "rose" }}
        testID="next-few-years-header"
      />
      {plusOn ? <Text color="secondary">{COPY.plus}</Text> : null}
      {needsPlus ? (
        <Button
          label={COPY.plusLink}
          accessibilityRole="link"
          variant="secondary"
          size="sm"
          style={styles.link}
          testID="next-few-years-plus"
          onPress={onOpenPlus}
        />
      ) : facts ? (
        <Dates facts={facts} {...dates} />
      ) : (
        <Skeleton label={PLANS_PHONE.loadingDates} testID="next-few-years-loading" />
      )}
    </View>
  );
}

function Dates({
  facts,
  goalsFailed,
  closed,
  plans,
  onOpenPage,
  onOpenPlan,
}: Omit<NextFewYearsProps, "facts" | "plusOn" | "needsPlus" | "onOpenPlus"> & {
  facts: NextYearsFacts;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [planId, setPlanId] = useState(NO_PLAN);
  const withChanges = plans.filter(({ changes }) => changes.length > 0);
  const plan = withChanges.find(({ id }) => id === planId);
  const list = selectNextFewYears(facts, { planChanges: plan?.changes, closed });
  const open = ({ kind, basis }: NextYearsRow) => {
    if (plan && basis === "plan") {
      onOpenPlan(plan.id);
    } else {
      onOpenPage(ACCOUNT_PAGE[kind] ?? "budget");
    }
  };
  const group = (heading: string, rows: ReadonlyArray<NextYearsRow>, isLater: boolean) => (
    <View key={heading} style={styles.group}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {heading}
      </Text>
      <Card padding="none">
        {rows.map((row) => {
          const id = `${row.kind}-${row.month}-${Object.values(row.link).join("-")}`;
          const basis = NEXT_YEARS_BASIS[row.basis];
          const words = nextYearsRowWords(row);
          return (
            <ListRow
              key={id}
              label={nextYearsRowDate(row, isLater)}
              details={basis === null ? [words] : [basis, words]}
              testID={`next-few-years-${id}`}
              onPress={() => open(row)}
            />
          );
        })}
      </Card>
    </View>
  );
  return (
    <>
      {withChanges.length > 0 ? (
        <FormField label={COPY.showPlan} testID="next-few-years-plan-field">
          <SelectField
            label={COPY.showPlan}
            options={[
              { value: NO_PLAN, label: COPY.noPlan },
              ...withChanges.map(({ id, name }) => ({ value: id, label: name })),
            ]}
            value={plan ? planId : NO_PLAN}
            testID="next-few-years-plan"
            onChange={setPlanId}
          />
        </FormField>
      ) : null}
      {goalsFailed && !closed.includes("savingsGoals") ? (
        <InlineAlert
          tone="info"
          haptic={false}
          message={COPY.goalsFailed}
          testID="next-few-years-goals-failed"
        />
      ) : null}
      {list.years.length === 0 && list.later.length === 0 ? (
        <EmptyState
          title={COPY.emptyTitle}
          description={COPY.empty}
          testID="next-few-years-empty"
        />
      ) : (
        <>
          {list.years.map(({ year, rows }) => group(String(year), rows, false))}
          {list.later.length > 0 ? group(COPY.later, list.later, true) : null}
          <View style={styles.group}>
            <Text accessibilityRole="header" textStyle="heading.sm">
              {COPY.assumptions}
            </Text>
            {nextYearsNotes(list).map((note) => (
              <Text key={note} textStyle="body.sm" color="secondary" tabular>
                {note}
              </Text>
            ))}
          </View>
        </>
      )}
    </>
  );
}
