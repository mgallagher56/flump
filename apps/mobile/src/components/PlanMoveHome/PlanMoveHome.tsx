import { STAMP_DUTY } from "@flump/copy/mortgageEstimates";
import { ZONE } from "@flump/copy/pay";
import { PLAN_LINE_WORDS } from "@flump/copy/planAChange";
import { PLAN_MOVE_HOME as COPY } from "@flump/copy/planAChangeForms";
import {
  asksFirstTime,
  moveHomeLoan,
  moveHomePayment,
  moveHomeTax,
  moveHomeUpFront,
  withHomeWay,
} from "@flump/finance-engine/plans";
import type { MoveHomeDraft, PickedLine } from "@flump/finance-engine/plans";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useFigureWords } from "../../features/budget/plans/figureWords";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { FormField } from "../FormField/FormField";
import { PercentInput } from "../PercentInput/PercentInput";
import { PlanChoice } from "../PlanChoice/PlanChoice";
import { PlanLineChoices } from "../PlanLineChoices/PlanLineChoices";
import { PlanMoneyField } from "../PlanMoneyField/PlanMoneyField";
import type { PlanFieldForm, PlanMoneyName } from "../PlanMoneyField/PlanMoneyField";
import { ProjectionNotice } from "../ProjectionNotice/ProjectionNotice";
import { Text } from "../Text/Text";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { createStyles } from "./PlanMoveHome.styles";

const WAYS = [
  { value: "rent", label: COPY.rentWay },
  { value: "buy", label: COPY.buyWay },
] as const;
const PLACES = [
  { value: "ENGLAND_NI", label: STAMP_DUTY.englandNi },
  { value: "SCOTLAND", label: STAMP_DUTY.scotland },
  { value: "WALES", label: STAMP_DUTY.wales },
] as const;
const YES_NO = [
  { value: "yes", label: STAMP_DUTY.yes },
  { value: "no", label: STAMP_DUTY.no },
] as const;
const PAY_BY = [
  { value: "payment", label: COPY.payByPayment },
  { value: "rate", label: COPY.payByRate },
] as const;

const OPTIONAL = { optional: true };

type MoveMoney = Extract<PlanMoneyName, keyof MoveHomeDraft>;

export interface PlanMoveHomeProps {
  draft: MoveHomeDraft;
  offered: ReadonlyArray<PickedLine>;
  form: PlanFieldForm;
  hasNotice: boolean;
  onDraft: (draft: MoveHomeDraft) => void;
}

export function PlanMoveHome({ draft, offered, form, hasNotice, onDraft }: PlanMoveHomeProps) {
  const { testID, errorOf } = form;
  const change = (over: Partial<MoveHomeDraft>) => onDraft({ ...draft, ...over });
  const money = (
    field: MoveMoney,
    label: string,
    more: { hint?: string; optional?: boolean } = {},
  ) => (
    <PlanMoneyField
      label={label}
      field={field}
      value={draft[field]}
      form={form}
      onChange={(value) => change({ [field]: value })}
      {...more}
    />
  );
  const tax = moveHomeTax(draft);
  const loan = moveHomeLoan(draft);
  const payment = moveHomePayment(draft);
  const upFront = moveHomeUpFront(draft);
  return (
    <>
      <PlanChoice
        label={COPY.way}
        options={WAYS}
        value={draft.way}
        error={errorOf("homeWay")}
        onChange={(way) => onDraft(withHomeWay(draft, way))}
        testID={`${testID}-homeWay`}
      />
      {offered.length > 0 ? (
        <PlanLineChoices
          label={COPY.lines}
          offered={offered}
          picked={draft.lines}
          onPick={(lines) => change({ lines })}
          testID={`${testID}-line`}
        />
      ) : null}
      {draft.way === "rent" ? (
        <>
          {money("rent", COPY.rent)}
          {money("deposit", COPY.deposit)}
        </>
      ) : null}
      {draft.way === "buy" ? (
        <>
          {money("price", COPY.price)}
          {money("deposit", COPY.deposit)}
          {draft.ukTax ? (
            <PlanChoice
              label={STAMP_DUTY.place}
              options={PLACES}
              value={draft.place}
              error={errorOf("place")}
              onChange={(place) => change({ place, firstTime: null })}
              testID={`${testID}-place`}
            />
          ) : (
            money("tax", COPY.tax, OPTIONAL)
          )}
          {asksFirstTime(draft) ? (
            <PlanChoice
              label={STAMP_DUTY.firstTimeBuyer}
              hint={STAMP_DUTY.firstTimeBuyerHint}
              options={YES_NO}
              value={draft.firstTime === null ? null : draft.firstTime ? "yes" : "no"}
              error={errorOf("firstTime")}
              onChange={(answer) => change({ firstTime: answer === "yes" })}
              testID={`${testID}-firstTime`}
            />
          ) : null}
          {tax ? (
            <Worked
              figure={COPY.taxLine(PLAN_LINE_WORDS.propertyTax(draft.place), tax.taxGbp)}
              note={STAMP_DUTY.notIncluded}
              testID={`${testID}-move-tax`}
            >
              <ProjectionNotice
                lead={ZONE.unverifiedBanner}
                leadOnly={hasNotice}
                testID={`${testID}-notice`}
              />
            </Worked>
          ) : null}
          {loan === 0 ? (
            <Text textStyle="body.sm" color="secondary">
              {COPY.noLoan}
            </Text>
          ) : (
            <PlanChoice
              label={COPY.payBy}
              options={PAY_BY}
              value={draft.payBy}
              error={errorOf("payBy")}
              onChange={(payBy) => change({ payBy, payment: null, rate: null, years: null })}
              testID={`${testID}-payBy`}
            />
          )}
          {loan !== 0 && draft.payBy === "payment" ? money("payment", COPY.payment) : null}
          {loan !== 0 && draft.payBy === "rate" ? (
            <>
              <FormField label={COPY.rate} error={errorOf("rate")}>
                <PercentInput
                  value={draft.rate}
                  onValueChange={(rate) => change({ rate })}
                  accessibilityLabel={COPY.rate}
                  testID={`${testID}-rate`}
                />
              </FormField>
              <FormField label={COPY.years} error={errorOf("years")}>
                <WholeNumberInput
                  value={draft.years}
                  onValueChange={(years) => change({ years })}
                  accessibilityLabel={COPY.years}
                  testID={`${testID}-years`}
                />
              </FormField>
              {loan !== null && payment !== null ? (
                <Worked
                  figure={COPY.worked(loan, payment)}
                  note={COPY.workedNotice}
                  testID={`${testID}-move-payment`}
                />
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
      {draft.way === null ? null : (
        <>
          {money("costs", COPY.costs, { ...OPTIONAL, hint: COPY.costsHint })}
          {money("sale", COPY.sale, OPTIONAL)}
          {draft.ukTax ? money("councilTax", COPY.councilTax, OPTIONAL) : null}
          {money("energy", COPY.energy, OPTIONAL)}
        </>
      )}
      {upFront === null ? null : (
        <Worked
          figure={COPY.upFront(upFront)}
          note={COPY.upFrontHint}
          testID={`${testID}-move-up-front`}
        />
      )}
    </>
  );
}

function Worked({
  figure,
  note,
  children,
  testID,
}: {
  figure: string;
  note: string;
  children?: ReactNode;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const words = useFigureWords();
  return (
    <View style={styles.worked} testID={testID}>
      <Text textStyle="label.md" tabular accessibilityLabel={words.spoken(figure)}>
        {words.shown(figure)}
      </Text>
      <Text textStyle="body.sm" color="secondary">
        {note}
      </Text>
      {children}
    </View>
  );
}
