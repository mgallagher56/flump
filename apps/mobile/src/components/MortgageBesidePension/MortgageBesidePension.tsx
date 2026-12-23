import { endsWithMortgageLine } from "@flump/copy/mortgage";
import {
  BESIDE_PENSION,
  besidePensionAnnouncement,
  besidePensionGap,
  besidePensionSides,
  PAY_IN_OPTIONS,
  withdrawalTaxOption,
} from "@flump/copy/mortgageBesidePension";
import type { BesidePensionSide } from "@flump/copy/mortgageBesidePension";
import type { MortgageScenarioValues, RepaymentType } from "@flump/finance-engine/mortgage";
import {
  MORTGAGE_BESIDE_PENSION_START,
  pensionPayInChoices,
  selectMortgageBesidePension,
  withdrawalTaxChoices,
} from "@flump/finance-engine/mortgage-beside-pension";
import type {
  MortgageBesidePensionSaved,
  PensionPayIn,
} from "@flump/finance-engine/mortgage-beside-pension";
import { useMemo } from "react";
import { View } from "react-native";
import { textStyle } from "../../theme/textStyle";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../DataList/DataList";
import { FormField } from "../FormField/FormField";
import { fitScaleFrom } from "../Money/Money.styles";
import { SelectField } from "../SelectField/SelectField";
import { SimulatorSplitLayout } from "../SimulatorSplitLayout/SimulatorSplitLayout";
import { Text } from "../Text/Text";
import { ToolInputs } from "../ToolInputs/ToolInputs";
import { useSettledAnnouncement } from "../ToolOutcome/ToolOutcome";
import { createStyles } from "./MortgageBesidePension.styles";

/** The tool's own inputs. The caller holds them, so a change of tool or a closed zone loses none. */
export interface BesidePensionInputs {
  /** Null until chosen: the first way that can be worked out. */
  payIn: PensionPayIn | null;
  /** Null while blank, as `years`: the figures then use where it starts. */
  growth: number | null;
  taxPct: number;
  years: number | null;
}

export const BESIDE_PENSION_START: BesidePensionInputs = {
  payIn: null,
  growth: MORTGAGE_BESIDE_PENSION_START.growthPct,
  taxPct: MORTGAGE_BESIDE_PENSION_START.withdrawalTaxPct,
  years: MORTGAGE_BESIDE_PENSION_START.years,
};

/** True when any of the tool's own inputs is not where it starts, so Reset is offered. */
export const besidePensionInputsChanged = (inputs: BesidePensionInputs) =>
  inputs.payIn !== BESIDE_PENSION_START.payIn ||
  inputs.growth !== BESIDE_PENSION_START.growth ||
  inputs.taxPct !== BESIDE_PENSION_START.taxPct ||
  inputs.years !== BESIDE_PENSION_START.years;

export interface MortgageBesidePensionProps {
  /** The zone's figures; its overpayment is the amount on both sides. */
  values: MortgageScenarioValues;
  mortgageType: RepaymentType;
  onOverpaymentChange: (value: number) => void;
  inputs: BesidePensionInputs;
  onInputsChange: (change: Partial<BesidePensionInputs>) => void;
  /** The saved pay, pension contribution and accounts the pension side reads. */
  saved: MortgageBesidePensionSaved;
  /** The day the figures are worked out from. */
  today: Date;
  /** Defaults to "mortgage-beside-pension". */
  testID?: string;
}

/** Web's sliders' ranges, typed here. */
const AMOUNT_LIMIT = { min: 0, max: 10_000, step: 1 } as const;
const GROWTH_LIMIT = { min: 0, max: 12, step: 0.5 } as const;

/**
 * Web's "Overpay beside a pension" with typed amounts in place of sliders: the same amount less
 * take-home pay each month, overpaid on the mortgage beside paid into a pension. UK only, behind
 * the `overpayBesidePension` area. Two sides with the same rows, the mortgage first whatever the
 * figures: no difference, no winner and no way on to do either (advice policy R1, R2). What each
 * side leaves out stays in view (R4). Every figure is the engine's; nothing is saved.
 */
export function MortgageBesidePension({
  values,
  mortgageType,
  onOverpaymentChange,
  inputs,
  onInputsChange,
  saved,
  today,
  testID = "mortgage-beside-pension",
}: MortgageBesidePensionProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { payIn: chosenPayIn, growth, taxPct, years } = inputs;

  const payInChoices = useMemo(() => pensionPayInChoices(saved.profile), [saved.profile]);
  const taxChoices = useMemo(
    () => withdrawalTaxChoices(saved.profile, today),
    [saved.profile, today],
  );
  const payIn: PensionPayIn =
    chosenPayIn !== null && payInChoices.includes(chosenPayIn)
      ? chosenPayIn
      : (payInChoices[0] ?? "own");
  // A blank field shows blank, and the figures use where it starts: each side names the rate used.
  const growthPct = growth ?? MORTGAGE_BESIDE_PENSION_START.growthPct;
  // The mortgage's own term, which the amount never moves. Past it, the result says so.
  const maxYears = Math.max(1, Math.ceil(values.remainingTerm));
  const yearsUsed = years ?? MORTGAGE_BESIDE_PENSION_START.years;

  const result = useMemo(
    () =>
      selectMortgageBesidePension({
        loanAmount: values.loanAmount,
        annualRatePct: values.interestRate,
        termYears: values.remainingTerm,
        mortgageType,
        monthly: values.overpayment,
        years: yearsUsed,
        payIn,
        growthPct,
        withdrawalTaxPct: taxPct,
        saved,
        today,
      }),
    [values, mortgageType, yearsUsed, payIn, growthPct, taxPct, saved, today],
  );
  const sides =
    result.status === "ready"
      ? besidePensionSides(result, {
          payIn,
          salarySacrifice: saved.profile?.isSalarySacrifice === true,
          growthPct,
          withdrawalTaxPct: taxPct,
          interestOnly: mortgageType === "interest-only",
          monthly: values.overpayment,
        })
      : null;
  const gap = result.status === "unavailable" ? besidePensionGap(result.gap) : null;
  // The gap is read too, so the figures never go silently.
  useSettledAnnouncement(sides ? besidePensionAnnouncement(sides) : (gap ?? undefined));

  const controls = (
    <View style={styles.fields}>
      <ToolInputs
        fields={[
          {
            key: "monthly",
            kind: "money",
            label: BESIDE_PENSION.monthly,
            hint: BESIDE_PENSION.monthlyHint,
            limit: AMOUNT_LIMIT,
            value: values.overpayment > 0 ? values.overpayment : null,
          },
        ]}
        onChange={(_, value) => onOverpaymentChange(value ?? 0)}
        testID={testID}
      />
      {payInChoices.length > 1 ? (
        <FormField label={BESIDE_PENSION.payIn}>
          <SelectField
            label={BESIDE_PENSION.payIn}
            options={payInChoices.map((value) => ({ value, label: PAY_IN_OPTIONS[value] }))}
            value={payIn}
            onChange={(value) =>
              onInputsChange({ payIn: value === payInChoices[0] ? null : value })
            }
            testID={`${testID}-pay-in`}
          />
        </FormField>
      ) : null}
      <ToolInputs
        fields={[
          {
            key: "growth",
            kind: "percent",
            decimals: 1,
            label: BESIDE_PENSION.growth,
            hint: BESIDE_PENSION.growthHint,
            limit: GROWTH_LIMIT,
            value: growth,
          },
        ]}
        onChange={(_, value) => onInputsChange({ growth: value })}
        testID={testID}
      />
      <CollapsibleDrawer
        label={BESIDE_PENSION.more}
        openLabel={BESIDE_PENSION.moreOpen}
        testID={`${testID}-more`}
      >
        <View style={styles.fields}>
          <FormField label={BESIDE_PENSION.withdrawalTax} hint={BESIDE_PENSION.withdrawalTaxHint}>
            <SelectField
              label={BESIDE_PENSION.withdrawalTax}
              options={taxChoices.map((rate) => ({
                value: String(rate),
                label: withdrawalTaxOption(rate),
              }))}
              value={String(taxPct)}
              onChange={(value) => onInputsChange({ taxPct: Number(value) })}
              testID={`${testID}-tax`}
            />
          </FormField>
          <ToolInputs
            fields={[
              {
                key: "years",
                kind: "whole",
                label: BESIDE_PENSION.years,
                limit: { min: 1, max: maxYears, step: 1 },
                value: years === null ? null : Math.min(years, maxYears),
              },
            ]}
            onChange={(_, value) => onInputsChange({ years: value })}
            testID={testID}
          />
        </View>
      </CollapsibleDrawer>
    </View>
  );

  return (
    <SimulatorSplitLayout
      controls={controls}
      controlsSpan={4}
      results={
        sides === null || result.status === "unavailable" ? (
          <Text color="secondary" wholeWords testID={`${testID}-gap`}>
            {gap}
          </Text>
        ) : (
          <View style={styles.results}>
            {sides.map((side) => (
              <Side key={side.id} side={side} testID={`${testID}-${side.id}`} />
            ))}
            {result.endsWithMortgage ? (
              <Text textStyle="body.sm" color="secondary" testID={`${testID}-ends`}>
                {endsWithMortgageLine(result.months)}
              </Text>
            ) : null}
            <Text textStyle="body.sm" color="secondary">
              {BESIDE_PENSION.held}
            </Text>
          </View>
        )
      }
      testID={testID}
    />
  );
}

/**
 * One way's title, total, rows and lines. Its rows are a card already (`DataList`), so it has none of
 * its own: a card round that card left the words too little room at the largest text, and the title
 * broke inside a word ("Overpayi / ng", iPhone check, 23 December 2026).
 */
function Side({ side, testID }: { side: BesidePensionSide; testID: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.side} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.sm" wholeWords>
        {side.title}
      </Text>
      <View
        accessible
        accessibilityLabel={`${side.totalLabel}, ${side.total}`}
        style={styles.total}
        testID={`${testID}-total`}
      >
        <Text textStyle="body.sm" color="secondary">
          {side.totalLabel}
        </Text>
        <Text
          textStyle="heading.md"
          tabular
          // On one line, shrinking to fit, as `Money` draws a figure: never broken mid-number.
          lineClamp={1}
          adjustsFontSizeToFit
          minimumFontScale={fitScaleFrom(textStyle("heading.md").fontSize)}
        >
          {side.total}
        </Text>
      </View>
      <DataList
        rows={side.rows.map((row) => ({ id: row.id, label: row.label, figure: row.value }))}
        testID={`${testID}-rows`}
      />
      <View style={styles.lines}>
        {side.lines.map((line) => (
          <Text key={line} textStyle="body.sm" color="secondary" tabular>
            {line}
          </Text>
        ))}
      </View>
    </View>
  );
}
