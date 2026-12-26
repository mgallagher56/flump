import { ZONE } from "@flump/copy/pay";
import { PLAN_FORM } from "@flump/copy/planAChange";
import { PLAN_NEW_PAY as COPY } from "@flump/copy/planAChangeForms";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { newPayEstimate, withNewPay } from "@flump/finance-engine/plans";
import type { NewPayDraft, NewPayEstimate, PayPage } from "@flump/finance-engine/plans";
import { useMemo } from "react";
import { View } from "react-native";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { FormField } from "../FormField/FormField";
import { Money, spokenPounds } from "../Money/Money";
import { PercentInput } from "../PercentInput/PercentInput";
import { PlanChoice } from "../PlanChoice/PlanChoice";
import { PlanMoneyField } from "../PlanMoneyField/PlanMoneyField";
import type { PlanFieldForm } from "../PlanMoneyField/PlanMoneyField";
import { ProjectionNotice } from "../ProjectionNotice/ProjectionNotice";
import { Text } from "../Text/Text";
import { createStyles } from "./PlanNewPay.styles";

const WAYS = [
  { value: "hours", label: COPY.hours },
  { value: "salary", label: COPY.salary },
] as const;

const PARTS = [
  ["payBeforeTax", COPY.payBeforeTax],
  ["incomeTax", COPY.incomeTax],
  ["nationalInsurance", COPY.nationalInsurance],
  ["pension", COPY.pension],
  ["studentLoan", COPY.studentLoan],
  ["takeHome", COPY.takeHome],
] as const;

const SIDES = [
  { key: "now", label: COPY.now },
  { key: "next", label: COPY.next },
] as const;

export interface PlanNewPayProps {
  draft: NewPayDraft;
  pay: PayPage;
  form: PlanFieldForm;
  hasNotice: boolean;
  onDraft: (draft: NewPayDraft) => void;
  onOpenRetirement?: () => void;
}

export function PlanNewPay({
  draft,
  pay,
  form,
  hasNotice,
  onDraft,
  onOpenRetirement,
}: PlanNewPayProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { testID, errorOf } = form;
  const change = (over: Partial<NewPayDraft>) => onDraft(withNewPay(pay, { ...draft, ...over }));
  const estimate = newPayEstimate(pay, draft);
  const hours = (field: "hoursNow" | "hoursNew") => (
    <FormField label={COPY[field]} error={errorOf(field)}>
      <PercentInput
        value={draft[field]}
        suffix={null}
        onValueChange={(value) => change({ [field]: value })}
        accessibilityLabel={COPY[field]}
        testID={`${testID}-${field}`}
      />
    </FormField>
  );
  return (
    <>
      {draft.worksOut ? (
        <>
          <PlanChoice
            label={COPY.by}
            options={WAYS}
            value={draft.by}
            error={errorOf("newPayBy")}
            onChange={(by) => change({ by, hoursNow: null, hoursNew: null, salary: null })}
            testID={`${testID}-newPayBy`}
          />
          {draft.by === "hours" ? (
            <>
              {hours("hoursNow")}
              {hours("hoursNew")}
            </>
          ) : null}
          {draft.by === "salary" ? (
            <PlanMoneyField
              label={COPY.salaryAmount}
              field="salary"
              value={draft.salary}
              form={form}
              onChange={(salary) => change({ salary })}
            />
          ) : null}
        </>
      ) : (
        <PlanMoneyField
          label={PLAN_FORM.lowerPayAmount}
          hint={draft.joint ? PLAN_FORM.jointPayHint : PLAN_FORM.lowerPayHint}
          field="amount"
          value={draft.amount}
          form={form}
          onChange={(amount) => change({ amount })}
        />
      )}
      {estimate ? (
        <View style={styles.result} testID={`${testID}-new-pay`}>
          <Working estimate={estimate} testID={`${testID}-new-pay`} />
          <Text textStyle="body.sm" color="secondary">
            {[COPY.assumes, ...estimate.notes].join(" ")}
          </Text>
          <ProjectionNotice
            lead={ZONE.unverifiedBanner}
            leadOnly={hasNotice}
            testID={`${testID}-notice`}
          />
        </View>
      ) : null}
      {onOpenRetirement ? (
        <View style={styles.retirement} testID={`${testID}-retirement`}>
          <Text textStyle="body.sm" color="secondary">
            {`${COPY.retirement.before}${COPY.retirement.link}${COPY.retirement.after}`}
          </Text>
          <Button
            label={COPY.retirement.link}
            variant="link"
            size="sm"
            accessibilityRole="link"
            style={styles.link}
            testID={`${testID}-retirement-link`}
            onPress={onOpenRetirement}
          />
        </View>
      ) : null}
    </>
  );
}

function Working({ estimate, testID }: { estimate: NewPayEstimate; testID: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const hidden = useAmountsHidden();
  return (
    <>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {COPY.working}
      </Text>
      <Card padding="none">
        <View
          accessible
          accessibilityLabel={COPY.aMonth}
          style={[styles.row, stacked ? styles.stacked : null]}
        >
          <Text textStyle="body.sm" color="secondary" style={stacked ? null : styles.name}>
            {COPY.aMonth}
          </Text>
          {stacked
            ? null
            : SIDES.map(({ key, label }) => (
                <View key={key} style={styles.cell}>
                  <Text textStyle="label.sm" style={styles.end}>
                    {label}
                  </Text>
                </View>
              ))}
        </View>
        {PARTS.map(([part, name]) => {
          const isTotal = part === "takeHome";
          const figures = SIDES.map(({ key, label }) => ({
            key,
            label,
            value:
              part === "payBeforeTax"
                ? (estimate[key].workings.payBeforeTax.total ?? null)
                : estimate[key].monthlyParts[part],
          }));
          return (
            <View
              key={part}
              accessible
              accessibilityLabel={[
                name,
                ...figures.map(
                  ({ label, value }) =>
                    `${label} ${hidden ? HIDE_AMOUNTS.spoken : spokenPounds(value)}`,
                ),
              ].join(", ")}
              style={[
                styles.row,
                styles.divided,
                isTotal ? styles.total : null,
                stacked ? styles.stacked : null,
              ]}
              testID={`${testID}-${part}`}
            >
              <Text
                textStyle={isTotal ? "label.md" : "body.md"}
                style={stacked ? null : styles.name}
              >
                {name}
              </Text>
              {figures.map(({ key, label, value }) => (
                <View
                  key={`${key}-${stacked ? "stacked" : "beside"}`}
                  style={stacked ? null : styles.cell}
                >
                  {stacked ? (
                    <Text textStyle="body.sm" color="secondary">
                      {label}
                    </Text>
                  ) : null}
                  <Money value={value} />
                </View>
              ))}
            </View>
          );
        })}
      </Card>
    </>
  );
}
