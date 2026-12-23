import {
  CALCULATORS,
  DEBT_METHODS,
  DEDUCTION_ROWS,
  DEDUCTIONS,
  dateAvalancheSooner,
  dateSnowballSooner,
  debtMethodsAnnouncement,
  MORTGAGE_ISA,
  mortgageIsaAnnouncement,
  mortgageIsaSooner,
  NOT_CONFIRMED,
  OVERDRAFT,
  overdraftAnnouncement,
  overdraftMonthLine,
  PAY_RISE,
  PAY_RISE_FROM_PAY,
  PAY_RISE_HOUSEHOLD,
  PAY_RISE_PENSION_METHODS,
  PAY_RISE_PLAN_LABELS,
  payRiseAnnouncement,
  payRisePensionSentence,
  SECTION24,
  section24Announcement,
  section24CarriedForward,
  STUDENT_LOAN,
  STUDENT_LOAN_PLANS,
  studentLoanAnnouncement,
  studentLoanAssumptions,
  studentLoanRate,
  studentLoanWrittenOff,
  TAX_ASSUMPTIONS,
  TAX_TRAP,
  TAX_TRAP_CHILDCARE_LINK,
  TAX_TRAP_CHILDCARE_URL,
  TAX_TRAP_MORE,
  TAX_TRAP_REGIONS,
  taxTrapAnnouncement,
  taxTrapAnnualAllowance,
  taxTrapChildcareNote,
  taxTrapChildcareStatus,
  taxTrapFactLine,
  taxTrapGiftAidWorking,
  taxTrapReachNotAbove,
  taxTrapReachOverLimit,
  taxTrapReachTitle,
  taxTrapTaperNote,
  UNVERIFIED_LEAD,
  ZERO_PERCENT,
  ZERO_PERCENT_NOTHING_OWED_ANNOUNCEMENT,
  zeroPercentAnnouncement,
} from "@flump/copy/calculators";
import type { TaxAssumptionCode } from "@flump/copy/calculators";
import {
  CHILD_BENEFIT,
  CHILD_BENEFIT_TOOL,
  CHILD_BENEFIT_TOOL_CHILDREN,
  childBenefitRows,
  childBenefitToolAnnouncement,
  childBenefitWorking,
} from "@flump/copy/childBenefit";
import type { ChildBenefitRow } from "@flump/copy/childBenefit";
import {
  CHILDCARE,
  CHILDCARE_FUNDED_LINKS,
  CHILDCARE_NATION_LABELS,
  CHILDCARE_NI_SUBSIDY_LINK,
  CHILDCARE_TAX_FREE_LINK,
  childcareAnnouncement,
  childcareFundedConditions,
  childcareFundedHint,
  childcareHoursLine,
  childcareMonthCaption,
  childcareNiSubsidyConditions,
  childcareRulesOutOfDate,
  childcareRulesYear,
  childcareSteps,
  childcareTaxFreeConditions,
} from "@flump/copy/childcare";
import { asAtTaxYear } from "@flump/copy/pension";
import { SPLIT_BILL, splitBillAnnouncement, splitBillCaption } from "@flump/copy/splitBill";
import {
  STUDENT_LOAN_PAYMENT_LINES,
  STUDENT_LOAN_PENSION,
  STUDENT_LOAN_PENSION_LINES,
  studentLoanPensionAnnouncement,
  studentLoanPensionNotice,
  studentLoanPensionRows,
  studentLoanPensionWorking,
} from "@flump/copy/studentLoanPension";
import {
  CHILD_BENEFIT_TOOL_EXAMPLE,
  CHILD_BENEFIT_TOOL_LIMITS,
  childBenefitTool,
  childcareBudgetAmount,
  CHILDCARE_EXAMPLE,
  CHILDCARE_LIMITS,
  CHILDCARE_NATIONS,
  childcareFundedStart,
  childcareTool,
  coupleHicbcLiableIsViewer,
  DEBT_METHODS_EXAMPLE_DEBTS,
  DEBT_METHODS_EXAMPLE_EXTRA,
  DEBT_METHODS_LIMITS,
  debtMethodsPayoffDuration,
  debtMethodsTool,
  MORTGAGE_ISA_EXAMPLE,
  MORTGAGE_ISA_LIMITS,
  mortgageVsIsaTool,
  OVERDRAFT_EXAMPLE,
  OVERDRAFT_LIMITS,
  overdraftTool,
  PAY_RISE_EXTRA_PENSION_START,
  PAY_RISE_LIMITS,
  deductionRowsShown,
  floorAtZero,
  holdAtLimit,
  joinStudentLoanPlans,
  parseStudentLoanPlans,
  payRiseExampleValues,
  payRiseSavedValues,
  payRiseTool,
  penceDigits,
  percentFractionDigits,
  SECTION24_TOOL_EXAMPLE,
  SECTION24_TOOL_LIMITS,
  section24Tool,
  SPLIT_BILL_EXAMPLE,
  SPLIT_BILL_LIMITS,
  splitBillTool,
  STUDENT_LOAN_PENSION_EXAMPLE,
  STUDENT_LOAN_PENSION_LIMITS,
  STUDENT_LOAN_TOOL_EXAMPLE,
  STUDENT_LOAN_TOOL_LIMITS,
  studentLoanPensionTool,
  studentLoanTool,
  SUPPORTED_UK_TAX_YEARS,
  TAX_TRAP_CHILDCARE_LIMIT,
  TAX_TRAP_EXAMPLE,
  TAX_TRAP_LIMITS,
  taxTrapTool,
  ZERO_PERCENT_EXAMPLE,
  ZERO_PERCENT_LIMITS,
  zeroPercentTool,
} from "@flump/finance-engine/calculators";
import type {
  ChildBenefitToolInput,
  ChildcareNation,
  ChildcareToolInput,
  DebtMethodCard,
  DebtMethodsRow,
  HouseholdHigherIncome,
  PayRisePensionMethod,
  PayRiseSaved,
  PayRiseValues,
  SplitBillToolInput,
  StudentLoanPensionInput,
  StudentLoanToolPlan,
  UkTaxRegion,
} from "@flump/finance-engine/calculators";
import { formatDuration, formatPercent } from "@flump/format";
import { useLayoutEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Linking, useWindowDimensions, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../../components/DataList/DataList";
import { DebtRowsEditor } from "../../components/DebtRowsEditor/DebtRowsEditor";
import { FormField } from "../../components/FormField/FormField";
import { IncomeComparisonSharing } from "../../components/IncomeComparisonSharing/IncomeComparisonSharing";
import type { IncomeComparisonSharingProps } from "../../components/IncomeComparisonSharing/IncomeComparisonSharing";
import { formatPounds, formatWholePounds } from "../../components/Money/Money";
import { ProjectionNotice } from "../../components/ProjectionNotice/ProjectionNotice";
import { Screen } from "../../components/Screen/Screen";
import { SelectField } from "../../components/SelectField/SelectField";
import { SimulatorSplitLayout } from "../../components/SimulatorSplitLayout/SimulatorSplitLayout";
import { StatusBadge } from "../../components/StatusBadge/StatusBadge";
import { Switch } from "../../components/Switch/Switch";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { Text } from "../../components/Text/Text";
import { ToolInputs } from "../../components/ToolInputs/ToolInputs";
import type { ToolField } from "../../components/ToolInputs/ToolInputs";
import { ToolOutcome, useSettledAnnouncement } from "../../components/ToolOutcome/ToolOutcome";
import type { ToolFigure } from "../../components/ToolOutcome/ToolOutcome";
import { OPEN_FLUMP_WEBSITE, websiteButtonName } from "../../copy/navigation";
import { findTool } from "../../navigation/toolItems";
import type { ToolSlug } from "../../navigation/toolItems";
import type { WebLink } from "../../navigation/webLink";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { createStyles } from "./Calculator.styles";

export interface CalculatorProps {
  slug: ToolSlug;
  /**
   * The tool's page on the website, with its guide and common questions (ruling 3). Null only where
   * the build has no site address (signed out, E12 S17): then no website link shows.
   */
  guide: WebLink | null;
  /**
   * The saved pay details Pay hands over (ruling 6): the pay rise tool starts from them in place
   * of web's examples. Read once, when the tool opens; nothing typed goes back.
   */
  fromPay?: PayRiseSaved;
  /**
   * The pay rise tool, signed in only (E34 C6): whose saved income is higher in the person's
   * household. While Child Benefit is on and this is not null, it decides whether the charge is the
   * person's, and one line says so. Null or left out, nothing changes. Never pass it signed out.
   */
  householdHigherIncome?: HouseholdHigherIncome | null;
  /**
   * The pay rise tool, signed in only (E34 C6): the person's own "Compare my income" switch, shown
   * while Child Benefit is on. Null or left out (no household, offline), no switch shows.
   */
  incomeComparison?: IncomeComparisonSharingProps | null;
  /**
   * The childcare tool, signed in with Budget open: "Add to budget" hands over the cost a month in
   * whole pounds. Left out, there is no button. Never pass it signed out.
   */
  onAddToBudget?: (monthly: number) => void;
  /** Shown at the foot of the screen (used by signed-out routes for the sign-in prompt). */
  footer?: ReactNode;
}

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/**
 * The held block (description and outcome) stays in view while the inputs scroll only when the
 * text is under 150% and the whole held block takes under this share of the
 * screen's height (ruling 9); otherwise it scrolls with the page.
 */
const PIN_SHARE = 1 / 3;

/** The tool's place on the page, handed to its layout. */
type Page = Pick<CalculatorProps, "slug" | "guide" | "footer">;

/** The held block's height, with whether the page was wide when it was measured. */
interface HeldMeasure {
  wide: boolean;
  height: number;
}

/**
 * One calculator (E12 S14, plan 9.10g), as web's `/tools/<slug>`: the line under the title (the
 * header names the tool), the outcome above the inputs, closed drawers, the one projection notice,
 * then the website link to the tool's guide. No figure is read, saved or sent here, so there is no
 * loading, empty, error or offline state: the tools work with no connection (ruling 7). Every
 * figure, limit, starting value and state choice is the engine's
 * (`@flump/finance-engine/calculators`). The pay rise tool alone may start from saved pay, when
 * Pay opens it (`fromPay`), and takes the household's Child Benefit answer, and the
 * person's own comparison switch, from its route.
 */
export function Calculator({
  slug,
  guide,
  fromPay,
  householdHigherIncome = null,
  incomeComparison = null,
  onAddToBudget,
  footer,
}: CalculatorProps) {
  const page: Page = { slug, guide, footer };
  switch (slug) {
    case "uk-debt-snowball-vs-avalanche-calculator":
      return <DebtMethods page={page} />;
    case "0-percent-balance-transfer-payoff-calculator":
      return <ZeroPercent page={page} />;
    case "overdraft-cost-and-payoff-calculator":
      return <Overdraft page={page} />;
    case "split-a-bill-calculator":
      return <SplitBill page={page} />;
    case "childcare-cost-calculator":
      return <ChildcareCost page={page} onAddToBudget={onAddToBudget} />;
    case "child-benefit-calculator":
      return <ChildBenefitTool page={page} />;
    case "mortgage-overpayment-vs-isa-calculator":
      return <MortgageOrIsa page={page} />;
    case "uk-student-loan-overpay-or-invest-calculator":
      return <StudentLoan page={page} />;
    case "student-loan-or-pension-calculator":
      return <StudentLoanOrPension page={page} />;
    case "section-24-landlord-tax-calculator":
      return <Section24 page={page} />;
    case "uk-100k-tax-trap-calculator":
      return <TaxTrap page={page} />;
    case "uk-pay-rise-take-home-calculator":
      return (
        <PayRise
          page={page}
          fromPay={fromPay}
          householdHigherIncome={householdHigherIncome}
          incomeComparison={incomeComparison}
        />
      );
    default:
      return <ToolPage page={page} />;
  }
}

/**
 * The page around a tool: the line, the outcome, the tool, the website link. The whole block that
 * would be held (the line over the outcome) is measured where it is drawn. While the page title
 * sits in the app header (`useScrollingTitle()` is null) and that block takes under a third of
 * the screen, it is held above the scrolling page (ruling 9), so the line is still read first as
 * on web. When the title scrolls with the page, or the block is a third of the screen or more,
 * nothing is held and title, line, outcome and inputs all scroll in order. The block stays in one
 * place in the React tree either way (Screen's `stickyHeader`), so pinning or unpinning never
 * remounts the outcome and its announcement is read once (S18 ruling 11).
 *
 * A wide page (tablet plan, piece 3, from 840) is web's tool page: the line across the top, then
 * the inputs beside the outcome (`ToolBody`). The outcome is in its column there, so nothing is
 * held. Unlike the inputs, the outcome is drawn afresh as the page crosses 840: it moves between
 * the held block and its column. That is safe because it holds no state of its own (every figure
 * comes from the tool's inputs, which stay put), and its announcement is read here in `ToolPage`,
 * a part that stays put, so crossing 840 does not read it again. A screen reader's focus on the
 * outcome is dropped as it moves, as on any part drawn afresh.
 */
function ToolPage({
  page: { slug, guide, footer },
  outcome,
  announcement,
  children,
}: {
  page: Page;
  outcome?: ReactNode;
  /** The outcome in web's words, read once the inputs settle (`useSettledAnnouncement`). */
  announcement?: string;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const tool = findTool(slug);
  const largeText = useLargeText();
  const { height: screenHeight } = useWindowDimensions();
  const [heldMeasure, setHeldMeasure] = useState<HeldMeasure | null>(null);
  // Whether the page came out wide: only `Screen` knows, so the held block reads it and says.
  const [wide, setWide] = useState(false);
  useSettledAnnouncement(announcement);
  // A height measured at the other wideness is stale: wide, the block is the line alone, so turning
  // narrow would otherwise pin the line and the outcome on the line's height, then unpin them once
  // the block is measured again. Until it is, nothing is held.
  const heldHeight = heldMeasure?.wide === wide ? heldMeasure.height : null;
  // Turning narrow to wide, the one commit before `Held`'s layout effect says so still has `wide`
  // false here, so it may be drawn pinned; the effect's update lands before paint, so that commit
  // is never seen and the held block is not remounted by it (the outer View stays the same element).
  const pinned =
    !wide &&
    !largeText &&
    outcome !== undefined &&
    heldHeight !== null &&
    heldHeight < screenHeight * PIN_SHARE;
  // The outer View is the same element pinned or not, so nothing remounts; it carries the page's
  // header id only while pinned, as Screen's header slot did.
  const stickyHeader = (
    <View testID={pinned ? `calculator-${slug}-header` : undefined}>
      <Held
        description={tool?.description ?? ""}
        outcome={outcome}
        onWide={setWide}
        onMeasure={(next) =>
          setHeldMeasure((was) =>
            was !== null && was.wide === next.wide && was.height === next.height ? was : next,
          )
        }
      />
    </View>
  );
  return (
    <Screen
      edges={EDGES}
      column="wide"
      keyboardAware
      stickyHeader={stickyHeader}
      stickyHeaderPinned={pinned}
      testID={`calculator-${slug}`}
    >
      {children}
      {guide ? (
        <View style={styles.guide}>
          <Button
            label={guide.exact ? CALCULATORS.guideOnWebsite : OPEN_FLUMP_WEBSITE}
            accessibilityLabel={websiteButtonName(guide, CALCULATORS.guideOnWebsite)}
            variant="link"
            size="sm"
            accessibilityRole="link"
            testID="calculator-guide"
            onPress={() => void Linking.openURL(guide.url)}
          />
        </View>
      ) : null}
      {footer}
    </Screen>
  );
}

/**
 * The block that may be held: the line, then the outcome on a phone or a page under 840. On a wide
 * page the outcome sits beside the inputs (`ToolBody`), so the line is all there is. Drawn inside
 * `Screen`, it tells the page whether it came out wide (before paint, so nothing is pinned wide).
 */
function Held({
  description,
  outcome,
  onWide,
  onMeasure,
}: {
  description: string;
  outcome: ReactNode;
  onWide: (wide: boolean) => void;
  onMeasure: (measure: HeldMeasure) => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { wide } = usePageLayout();
  useLayoutEffect(() => onWide(wide), [wide, onWide]);
  return (
    <View
      style={styles.held}
      testID="calculator-held"
      onLayout={(event) => onMeasure({ wide, height: event.nativeEvent.layout.height })}
    >
      <Text color="secondary" testID="calculator-description">
        {description}
      </Text>
      {outcome && !wide ? <View testID="calculator-outcome">{outcome}</View> : null}
    </View>
  );
}

/** A drawer of plain sentences, closed so the first view keeps to the outcome (web's P1). */
function Explainer({
  title,
  paragraphs,
  testID,
}: {
  title: string;
  paragraphs: ReadonlyArray<string>;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <CollapsibleDrawer label={title} openLabel={title} testID={testID}>
      <View style={styles.paragraphs}>
        {paragraphs.map((paragraph) => (
          <Text key={paragraph} textStyle="body.sm" color="secondary" tabular>
            {paragraph}
          </Text>
        ))}
      </View>
    </CollapsibleDrawer>
  );
}

/**
 * The parts every tool has, in web's order: outcome, inputs, drawers, the one notice. A refused
 * estimate (the engine's line in place of the outcome) has no drawers and no notice, as on web.
 */
function ToolLayout({
  page,
  outcome,
  announcement,
  inputs,
  drawers,
  notice = true,
  noticeLead,
}: {
  page: Page;
  outcome: ReactNode;
  /** Read from the page, keeping a single announcement when pinning changes (`ToolPage`). */
  announcement: string | undefined;
  inputs: ReactNode;
  drawers?: ReactNode;
  /** False while the engine refuses an estimate: there is no projection to qualify. */
  notice?: boolean;
  /** The notice's own first sentence: web's "Unverified estimate" lead on the tax tools. */
  noticeLead?: string;
}) {
  return (
    <ToolPage page={page} outcome={outcome} announcement={announcement}>
      <ToolBody
        outcome={outcome}
        inputs={inputs}
        drawers={drawers}
        notice={notice}
        noticeLead={noticeLead}
      />
    </ToolPage>
  );
}

/**
 * The tool under the line, as web's tool pages' `SimulatorSplitLayout`: the inputs (with their own
 * drawers) in 5 twelfths on the left of a wide page, and the outcome, the drawers that explain it
 * and the notice in the rest. On a phone or a page under 840 the outcome is in the held block
 * above, and the inputs, drawers and notice follow one another 24 apart as before. The inputs stay
 * in one place in the tree as the tablet turns, so what is typed and an open drawer stay.
 */
function ToolBody({
  outcome,
  inputs,
  drawers,
  notice,
  noticeLead,
}: {
  outcome: ReactNode;
  inputs: ReactNode;
  drawers?: ReactNode;
  notice: boolean;
  noticeLead?: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { wide } = usePageLayout();
  // Nothing in the results column on a phone (a refused estimate): an empty slot, so no gap opens.
  const results =
    wide || drawers || notice ? (
      <>
        {wide ? <View testID="calculator-outcome">{outcome}</View> : null}
        {drawers ? <View style={styles.drawers}>{drawers}</View> : null}
        {notice ? <ProjectionNotice lead={noticeLead} /> : null}
      </>
    ) : null;
  return (
    <SimulatorSplitLayout controls={inputs} results={results} gap="6" testID="calculator-tool" />
  );
}

/** The engine's one line where it gives no estimate: never a figure, never £0. */
function Refusal({ text }: { text: string }) {
  return (
    <Text color="secondary" testID="calculator-refusal">
      {text}
    </Text>
  );
}

// ---------------------------------------------------------------------------------------------
// Debt payoff methods compared

/** One method's interest card: its total, the engine's words, or not paid off. */
const methodFigure = (label: string, card: DebtMethodCard): ToolFigure =>
  card.kind === "notPaidOff"
    ? {
        label,
        value: { kind: "text", text: DEBT_METHODS.notPaidOff },
        caption: DEBT_METHODS.notPaidOffDetail,
      }
    : {
        label,
        value: { kind: "money", amount: card.totalInterest },
        caption: card.kind === "nothingOwed" ? DEBT_METHODS.nothingOwedInterest : undefined,
      };

function DebtMethods({ page }: { page: Page }) {
  const [rows, setRows] = useState<ReadonlyArray<DebtMethodsRow>>(() =>
    DEBT_METHODS_EXAMPLE_DEBTS.map((row) => ({ ...row })),
  );
  const [extra, setExtra] = useState<number | null>(DEBT_METHODS_EXAMPLE_EXTRA);
  const tool = useMemo(() => debtMethodsTool({ debts: rows, extraPayment: extra }), [rows, extra]);
  const { avalanche, snowball } = tool.comparison;
  const { date } = tool;
  const headline: ToolFigure = {
    label: DEBT_METHODS.kpiDate,
    value: {
      kind: "text",
      text:
        date.kind === "nothingOwed"
          ? DEBT_METHODS.nothingOwed
          : date.kind === "notPaidOff"
            ? DEBT_METHODS.notPaidOff
            : date.date,
    },
    caption:
      date.kind === "nothingOwed"
        ? DEBT_METHODS.nothingOwedDetail
        : date.kind === "notPaidOff"
          ? DEBT_METHODS.notPaidOffDetail
          : date.kind === "same"
            ? DEBT_METHODS.dateSame
            : date.kind === "avalancheSooner"
              ? dateAvalancheSooner(date.otherDate)
              : dateSnowballSooner(date.otherDate),
  };
  const fields: ReadonlyArray<ToolField<"extra">> = [
    {
      key: "extra",
      label: DEBT_METHODS.extra,
      hint: DEBT_METHODS.extraHelp,
      kind: "money",
      limit: DEBT_METHODS_LIMITS.extra,
      value: extra,
    },
  ];
  const detailRows = [
    { id: "avalanche", label: DEBT_METHODS.avalancheRow, result: avalanche },
    { id: "snowball", label: DEBT_METHODS.snowballRow, result: snowball },
  ];
  return (
    <ToolLayout
      page={page}
      announcement={debtMethodsAnnouncement(tool.announcement, avalanche, snowball)}
      outcome={
        <ToolOutcome
          headline={headline}
          supporting={[
            methodFigure(DEBT_METHODS.kpiAvalanche, tool.avalanche),
            methodFigure(DEBT_METHODS.kpiSnowball, tool.snowball),
          ]}
        />
      }
      inputs={
        <>
          <DebtRowsEditor rows={rows} onRowsChange={setRows} />
          <ToolInputs fields={fields} onChange={(_key, value) => setExtra(value)} />
        </>
      }
      drawers={
        <>
          {tool.showDetails ? (
            <CollapsibleDrawer
              label={DEBT_METHODS.details}
              openLabel={DEBT_METHODS.details}
              testID="debt-methods-details"
            >
              <DataList
                caption={DEBT_METHODS.detailsCaption}
                rows={detailRows.map(({ id, label, result }) => ({
                  id,
                  label,
                  figure: formatWholePounds(result.totalInterest),
                  spoken: `${DEBT_METHODS.interestColumn} ${formatWholePounds(result.totalInterest)}`,
                  detail: { label: DEBT_METHODS.dateColumn, figure: result.debtFreeDate },
                  note: `${DEBT_METHODS.durationColumn}: ${debtMethodsPayoffDuration(result.months)}`,
                }))}
                testID="debt-methods-table"
              />
            </CollapsibleDrawer>
          ) : null}
          <Explainer
            title={DEBT_METHODS.explainerTitle}
            paragraphs={[DEBT_METHODS.explainer]}
            testID="debt-methods-explainer"
          />
        </>
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// When a 0% balance transfer ends

type ZeroKey = "balance" | "months" | "rate";

function ZeroPercent({ page }: { page: Page }) {
  const [values, setValues] = useState<Record<ZeroKey, number | null>>({
    balance: ZERO_PERCENT_EXAMPLE.balance,
    months: ZERO_PERCENT_EXAMPLE.months,
    rate: ZERO_PERCENT_EXAMPLE.rate,
  });
  const tool = useMemo(() => zeroPercentTool(values), [values]);
  const { cliff } = tool;
  const left: ToolFigure = {
    label: ZERO_PERCENT.kpiLeft,
    value: { kind: "money", amount: cliff.balanceRemainingIfMinimum },
    caption:
      tool.leftCaption === "nothingOwed"
        ? ZERO_PERCENT.kpiLeftNothingOwedSubtext
        : tool.leftCaption === "minimumClears"
          ? ZERO_PERCENT.kpiLeftClearedSubtext
          : ZERO_PERCENT.kpiLeftSubtext,
  };
  // The first-year interest goes when the minimum alone clears the balance (the engine's choice).
  const supporting: [ToolFigure] | [ToolFigure, ToolFigure] = tool.showInterest
    ? [
        left,
        {
          label: ZERO_PERCENT.kpiInterest,
          value: { kind: "money", amount: cliff.penaltyInterestFirstYearIfUnpaid },
          caption: ZERO_PERCENT.kpiInterestSubtext,
        },
      ]
    : [left];
  const fields: ReadonlyArray<ToolField<ZeroKey>> = [
    {
      key: "balance",
      label: ZERO_PERCENT.balance,
      kind: "money",
      limit: ZERO_PERCENT_LIMITS.balance,
      value: values.balance,
    },
    {
      key: "months",
      label: ZERO_PERCENT.months,
      kind: "whole",
      limit: ZERO_PERCENT_LIMITS.months,
      value: values.months,
    },
    {
      key: "rate",
      label: ZERO_PERCENT.rate,
      hint: ZERO_PERCENT.rateHelper,
      kind: "percent",
      decimals: 1,
      limit: ZERO_PERCENT_LIMITS.rate,
      value: values.rate,
    },
  ];
  return (
    <ToolLayout
      page={page}
      announcement={
        tool.announcement.kind === "nothingOwed"
          ? ZERO_PERCENT_NOTHING_OWED_ANNOUNCEMENT
          : zeroPercentAnnouncement(tool.announcement.monthlyPayment)
      }
      outcome={
        <ToolOutcome
          headline={{
            label: ZERO_PERCENT.kpiPayment,
            value: tool.nothingOwed
              ? { kind: "text", text: ZERO_PERCENT.nothingOwed }
              : { kind: "money", amount: cliff.requiredMonthlyPayment },
            caption: tool.nothingOwed
              ? ZERO_PERCENT.nothingOwedSubtext
              : ZERO_PERCENT.kpiPaymentSubtext,
          }}
          supporting={supporting}
        />
      }
      inputs={
        <ToolInputs
          fields={fields}
          onChange={(key, value) => setValues((was) => ({ ...was, [key]: value }))}
        />
      }
      drawers={
        <Explainer
          title={ZERO_PERCENT.explainerTitle}
          paragraphs={[
            ZERO_PERCENT.explainer,
            ZERO_PERCENT.minimumExplainer,
            ZERO_PERCENT.interestExplainer,
          ]}
          testID="zero-percent-explainer"
        />
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Overdraft interest

type OverdraftKey = "balance" | "rate";

function Overdraft({ page }: { page: Page }) {
  const [values, setValues] = useState<Record<OverdraftKey, number | null>>({
    balance: OVERDRAFT_EXAMPLE.balance,
    rate: OVERDRAFT_EXAMPLE.rate,
  });
  const tool = useMemo(() => overdraftTool(values), [values]);
  const fields: ReadonlyArray<ToolField<OverdraftKey>> = [
    {
      key: "balance",
      label: OVERDRAFT.balance,
      kind: "money",
      limit: OVERDRAFT_LIMITS.balance,
      value: values.balance,
    },
    {
      key: "rate",
      label: OVERDRAFT.rate,
      hint: OVERDRAFT.rateHelp,
      kind: "percent",
      decimals: 1,
      limit: OVERDRAFT_LIMITS.rate,
      value: values.rate,
    },
  ];
  return (
    <ToolLayout
      page={page}
      announcement={overdraftAnnouncement(tool.annualCost)}
      outcome={
        <ToolOutcome
          headline={{
            label: OVERDRAFT.kpiYear,
            value: { kind: "money", amount: tool.annualCost },
            caption: overdraftMonthLine(tool.monthlyCost),
          }}
        />
      }
      inputs={
        <ToolInputs
          fields={fields}
          onChange={(key, value) => setValues((was) => ({ ...was, [key]: value }))}
        />
      }
      drawers={
        <Explainer
          title={OVERDRAFT.explainerTitle}
          paragraphs={[OVERDRAFT.explainer]}
          testID="overdraft-explainer"
        />
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Split a bill

function SplitBill({ page }: { page: Page }) {
  const [values, setValues] = useState<SplitBillToolInput>(SPLIT_BILL_EXAMPLE);
  const tool = useMemo(() => splitBillTool(values), [values]);
  const fields: ReadonlyArray<ToolField<keyof SplitBillToolInput>> = [
    {
      key: "bill",
      label: SPLIT_BILL.bill,
      kind: "money",
      limit: SPLIT_BILL_LIMITS.bill,
      value: values.bill,
    },
    {
      key: "tipPercent",
      label: SPLIT_BILL.tip,
      hint: SPLIT_BILL.tipHelp,
      kind: "percent",
      limit: SPLIT_BILL_LIMITS.tipPercent,
      value: values.tipPercent,
    },
    {
      key: "people",
      label: SPLIT_BILL.people,
      kind: "whole",
      limit: SPLIT_BILL_LIMITS.people,
      value: values.people,
    },
  ];
  return (
    <ToolLayout
      page={page}
      announcement={splitBillAnnouncement(tool)}
      // A sum, not an estimate, so there is no projection to qualify.
      notice={false}
      outcome={
        <ToolOutcome
          headline={{
            label: SPLIT_BILL.each,
            value: { kind: "money", amount: tool.each, fractionDigits: 2 },
            caption: splitBillCaption(tool),
          }}
        />
      }
      inputs={
        <ToolInputs
          fields={fields}
          onChange={(key, value) => setValues((was) => ({ ...was, [key]: value }))}
        />
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Childcare cost

const CHILDCARE_NATION_OPTIONS = CHILDCARE_NATIONS.map((value) => ({
  value,
  label: CHILDCARE_NATION_LABELS[value],
}));

type ChildcareKey = "hoursPerWeek" | "weeksPerYear" | "hourlyRate" | "fundedHoursPerYear";

/** One support's main conditions, the same words for everyone, with its official page. */
function ChildcareConditions({
  id,
  heading,
  lines,
  link,
}: {
  id: string;
  heading: string;
  lines: ReadonlyArray<string>;
  link: { label: string; url: string };
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.paragraphs}>
      <Text textStyle="label.md" accessibilityRole="header">
        {heading}
      </Text>
      {lines.map((line) => (
        <Text key={line} textStyle="body.sm" color="secondary" tabular>
          {line}
        </Text>
      ))}
      <View style={styles.guide}>
        <Button
          label={link.label}
          variant="link"
          size="sm"
          accessibilityRole="link"
          testID={`childcare-link-${id}`}
          onPress={() => void Linking.openURL(link.url)}
        />
      </View>
    </View>
  );
}

/**
 * Web's `ChildcareCostCalculator`: the same engine tool and the same words. The support choices sit
 * in a drawer that starts open, since they are part of the figure shown. Nothing typed is saved.
 */
function ChildcareCost({
  page,
  onAddToBudget,
}: { page: Page } & Pick<CalculatorProps, "onAddToBudget">) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [values, setValues] = useState<ChildcareToolInput>(CHILDCARE_EXAMPLE);
  // Hours the person set themselves stay when the nation changes (advice policy v1.3).
  const [hoursSet, setHoursSet] = useState(false);
  const set = (change: Partial<ChildcareToolInput>) => setValues((was) => ({ ...was, ...change }));
  const tool = useMemo(() => childcareTool(values), [values]);
  const { rules, rulesYear, calendarYear, isFallback } = tool.context;
  const budgetAmount = childcareBudgetAmount(tool);
  const field = (
    key: ChildcareKey,
    label: string,
    kind: ToolField["kind"],
    hint?: string,
  ): ToolField<ChildcareKey> => ({
    key,
    label,
    hint,
    kind,
    limit: CHILDCARE_LIMITS[key],
    value: values[key],
  });
  // Words rather than a £0 that would read as an estimate.
  const figure = (amount: number) =>
    tool.outcome === "nothingEntered"
      ? ({ kind: "text", text: CHILDCARE.noEstimate } as const)
      : ({ kind: "money", amount } as const);
  const change = (key: ChildcareKey, value: number | null) => {
    if (key === "fundedHoursPerYear") {
      setHoursSet(true);
    }
    set({ [key]: value });
  };
  return (
    <ToolLayout
      page={page}
      announcement={childcareAnnouncement(tool)}
      noticeLead={CHILDCARE.noticeLead}
      outcome={
        <View style={styles.outcome}>
          <View style={styles.badge}>
            <StatusBadge label={childcareRulesYear(rulesYear)} testID="childcare-year" />
          </View>
          {isFallback ? (
            <Text
              textStyle="body.sm"
              color="secondary"
              tabular
              testID="childcare-rules-out-of-date"
            >
              {childcareRulesOutOfDate(rulesYear, calendarYear)}
            </Text>
          ) : null}
          <ToolOutcome
            headline={{
              label: CHILDCARE.kpiMonth,
              value: figure(tool.monthlyCost),
              caption: childcareMonthCaption(tool.outcome),
            }}
            supporting={[{ label: CHILDCARE.kpiYear, value: figure(tool.annualCost) }]}
          />
          <Text textStyle="body.sm" color="secondary" testID="childcare-not-checked">
            {CHILDCARE.notChecked}
          </Text>
        </View>
      }
      inputs={
        <>
          <ToolInputs
            fields={[
              field("hoursPerWeek", CHILDCARE.hoursPerWeek, "number"),
              field("weeksPerYear", CHILDCARE.weeksPerYear, "whole"),
              field("hourlyRate", CHILDCARE.hourlyRate, "money", CHILDCARE.hourlyRateHelp),
            ]}
            onChange={change}
          />
          <CollapsibleDrawer
            label={CHILDCARE.supportTitle}
            openLabel={CHILDCARE.supportTitle}
            initiallyOpen
            testID="childcare-support"
          >
            <View style={styles.outcome}>
              <FormField label={CHILDCARE.nation}>
                <SelectField<ChildcareNation>
                  label={CHILDCARE.nation}
                  options={CHILDCARE_NATION_OPTIONS}
                  value={values.nation}
                  // Until then they are the example's, so another nation brings its own.
                  onChange={(nation) =>
                    set(
                      hoursSet
                        ? { nation }
                        : { nation, fundedHoursPerYear: childcareFundedStart(nation) },
                    )
                  }
                  testID="childcare-nation"
                />
              </FormField>
              <ToolInputs
                fields={[
                  field(
                    "fundedHoursPerYear",
                    CHILDCARE.fundedHours,
                    "number",
                    childcareFundedHint(values.nation, rules),
                  ),
                ]}
                onChange={change}
              />
              <Switch
                label={CHILDCARE.taxFree}
                value={values.includeTaxFree}
                onValueChange={(includeTaxFree) => set({ includeTaxFree })}
                testID="childcare-tax-free"
              />
              {tool.showHigherLimit ? (
                <Switch
                  label={CHILDCARE.higherLimit}
                  value={values.higherLimit}
                  onValueChange={(higherLimit) => set({ higherLimit })}
                  testID="childcare-higher-limit"
                />
              ) : null}
              {tool.showNiSubsidy ? (
                <Switch
                  label={CHILDCARE.niSubsidy}
                  value={values.includeNiSubsidy}
                  onValueChange={(includeNiSubsidy) => set({ includeNiSubsidy })}
                  testID="childcare-ni-subsidy"
                />
              ) : null}
            </View>
          </CollapsibleDrawer>
        </>
      }
      drawers={
        <>
          {/* Under the inputs, not in the held outcome, which stays small enough to hold. */}
          {onAddToBudget && budgetAmount !== null ? (
            <Button
              label={CHILDCARE.addToBudget}
              testID="childcare-add-to-budget"
              onPress={() => onAddToBudget(budgetAmount)}
            />
          ) : null}
          <CollapsibleDrawer
            label={CHILDCARE.workingTitle}
            openLabel={CHILDCARE.workingTitle}
            testID="childcare-working"
          >
            <View style={styles.paragraphs}>
              <Text textStyle="body.sm" color="secondary" tabular>
                {childcareHoursLine(tool)}
              </Text>
              <DataList
                caption={CHILDCARE.workingCaption}
                rows={childcareSteps(tool, values.higherLimit)}
                testID="childcare-steps"
              />
              {CHILDCARE.assumptions.map((line) => (
                <Text key={line} textStyle="body.sm" color="secondary">
                  {line}
                </Text>
              ))}
            </View>
          </CollapsibleDrawer>
          <CollapsibleDrawer
            label={CHILDCARE.conditionsTitle}
            openLabel={CHILDCARE.conditionsTitle}
            testID="childcare-conditions"
          >
            <View style={styles.outcome}>
              <Text textStyle="body.sm" color="secondary">
                {CHILDCARE.conditionsIntro}
              </Text>
              <ChildcareConditions
                id="funded"
                heading={CHILDCARE.fundedHeading}
                lines={childcareFundedConditions(values.nation)}
                link={CHILDCARE_FUNDED_LINKS[values.nation]}
              />
              <ChildcareConditions
                id="tax-free"
                heading={CHILDCARE.taxFreeHeading}
                lines={childcareTaxFreeConditions(rules)}
                link={CHILDCARE_TAX_FREE_LINK}
              />
              {values.nation === "northernIreland" ? (
                <ChildcareConditions
                  id="ni-subsidy"
                  heading={CHILDCARE.niSubsidyHeading}
                  lines={childcareNiSubsidyConditions(rules)}
                  link={CHILDCARE_NI_SUBSIDY_LINK}
                />
              ) : null}
              <Text textStyle="body.sm" color="secondary">
                {CHILDCARE.universalCredit}
              </Text>
            </View>
          </CollapsibleDrawer>
        </>
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Child Benefit

const childBenefitFigure = (row: ChildBenefitRow): ToolFigure => ({
  label: row.label,
  value:
    row.amount === null
      ? { kind: "text", text: row.figure }
      : { kind: "money", amount: row.amount },
  caption: row.note,
});

/**
 * Web's `ChildBenefitCalculator`: the same engine tool and the same words as it and Income's Child
 * Benefit section. Nothing typed is saved, and it never says whether the person can get it.
 */
function ChildBenefitTool({ page }: { page: Page }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [values, setValues] = useState<ChildBenefitToolInput>(CHILD_BENEFIT_TOOL_EXAMPLE);
  const { year, banner, rules, estimate } = useMemo(() => childBenefitTool(values), [values]);
  const [benefit, charge, left] = childBenefitRows(estimate, rules).map(childBenefitFigure);
  const income: ToolField<"higherIncome"> = {
    key: "higherIncome",
    label: CHILD_BENEFIT.income,
    hint: CHILD_BENEFIT.incomeHint,
    kind: "money",
    limit: CHILD_BENEFIT_TOOL_LIMITS.higherIncome,
    value: values.higherIncome,
  };
  return (
    <ToolLayout
      page={page}
      announcement={childBenefitToolAnnouncement(estimate)}
      noticeLead={CHILD_BENEFIT_TOOL.noticeLead}
      outcome={
        <View style={styles.outcome}>
          <View style={styles.badge}>
            <StatusBadge label={asAtTaxYear(year)} testID="child-benefit-year" />
          </View>
          {/* Draws nothing when the rates are the calendar year's confirmed ones. */}
          <TaxRatesStatusBanner
            rates={{
              calendarYear: banner.calendarYear,
              ratesYear: year,
              isFallback: banner.isFallback,
              kind: banner.kind,
            }}
          />
          {benefit ? (
            <ToolOutcome
              headline={benefit}
              supporting={charge && left ? [charge, left] : charge ? [charge] : []}
            />
          ) : null}
          <Text textStyle="body.sm" color="secondary" testID="child-benefit-not-checked">
            {CHILD_BENEFIT_TOOL.notChecked}
          </Text>
          {estimate.charge === null ? (
            <Text textStyle="body.sm" color="secondary" testID="child-benefit-income-needed">
              {CHILD_BENEFIT.incomeNeeded}
            </Text>
          ) : null}
        </View>
      }
      inputs={
        <>
          <FormField label={CHILD_BENEFIT.children}>
            <SelectField
              label={CHILD_BENEFIT.children}
              options={CHILD_BENEFIT_TOOL_CHILDREN}
              value={String(values.children)}
              onChange={(children) => setValues((was) => ({ ...was, children: Number(children) }))}
              testID="child-benefit-children"
            />
          </FormField>
          <ToolInputs
            fields={[income]}
            onChange={(_, higherIncome) => setValues((was) => ({ ...was, higherIncome }))}
          />
        </>
      }
      drawers={
        <CollapsibleDrawer
          label={CHILD_BENEFIT.working}
          openLabel={CHILD_BENEFIT.working}
          testID="child-benefit-working"
        >
          <View style={styles.paragraphs}>
            {childBenefitWorking(estimate, rules, "calculator").map((line) => (
              <Text key={line} textStyle="body.sm" color="secondary" tabular>
                {line}
              </Text>
            ))}
            <View style={styles.guide}>
              <Button
                label={CHILD_BENEFIT.guidance}
                variant="link"
                size="sm"
                accessibilityRole="link"
                testID="child-benefit-link"
                onPress={() => void Linking.openURL(CHILD_BENEFIT.guidanceUrl)}
              />
            </View>
          </View>
        </CollapsibleDrawer>
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Mortgage overpayment or ISA

type MortgageKey = "balance" | "rate" | "extra" | "isaGrowth" | "termYears";

function MortgageOrIsa({ page }: { page: Page }) {
  const [values, setValues] = useState<Record<MortgageKey, number | null>>({
    balance: MORTGAGE_ISA_EXAMPLE.balance,
    rate: MORTGAGE_ISA_EXAMPLE.rate,
    extra: MORTGAGE_ISA_EXAMPLE.extra,
    isaGrowth: MORTGAGE_ISA_EXAMPLE.isaGrowth,
    termYears: MORTGAGE_ISA_EXAMPLE.termYears,
  });
  const tool = useMemo(() => mortgageVsIsaTool(values), [values]);
  const { result } = tool;
  const change = (key: MortgageKey, value: number | null) =>
    setValues((was) => ({ ...was, [key]: value }));
  const main: ReadonlyArray<ToolField<MortgageKey>> = [
    {
      key: "balance",
      label: MORTGAGE_ISA.balance,
      kind: "money",
      limit: MORTGAGE_ISA_LIMITS.balance,
      value: values.balance,
    },
    {
      key: "rate",
      label: MORTGAGE_ISA.rate,
      kind: "percent",
      decimals: 2,
      limit: MORTGAGE_ISA_LIMITS.rate,
      value: values.rate,
    },
    {
      key: "extra",
      label: MORTGAGE_ISA.extra,
      kind: "money",
      limit: MORTGAGE_ISA_LIMITS.extra,
      value: values.extra,
    },
  ];
  const more: ReadonlyArray<ToolField<MortgageKey>> = [
    {
      key: "isaGrowth",
      label: MORTGAGE_ISA.isaGrowth,
      kind: "percent",
      decimals: 2,
      limit: MORTGAGE_ISA_LIMITS.isaGrowth,
      value: values.isaGrowth,
    },
    {
      key: "termYears",
      label: MORTGAGE_ISA.term,
      kind: "whole",
      limit: MORTGAGE_ISA_LIMITS.termYears,
      value: values.termYears,
    },
  ];
  return (
    <ToolLayout
      page={page}
      announcement={mortgageIsaAnnouncement(result.interestSaved, result.isaGrowth)}
      outcome={
        <ToolOutcome
          headline={{
            label: MORTGAGE_ISA.kpiDifference,
            value: { kind: "money", amount: tool.difference },
            caption: MORTGAGE_ISA.kpiDifferenceSubtext,
          }}
          supporting={[
            {
              label: MORTGAGE_ISA.kpiInterestSaved,
              value: { kind: "money", amount: result.interestSaved },
              caption:
                tool.interestCaption === "noBalance"
                  ? MORTGAGE_ISA.kpiInterestSavedNoBalance
                  : tool.interestCaption === "noExtra"
                    ? MORTGAGE_ISA.kpiInterestSavedNoExtra
                    : MORTGAGE_ISA.kpiInterestSavedSubtext,
            },
            {
              label: MORTGAGE_ISA.kpiIsaGrowth,
              value: { kind: "money", amount: result.isaGrowth },
              caption: MORTGAGE_ISA.kpiIsaGrowthSubtext,
            },
          ]}
        />
      }
      inputs={
        <>
          <ToolInputs fields={main} onChange={change} />
          <CollapsibleDrawer
            label={MORTGAGE_ISA.moreOptions}
            openLabel={MORTGAGE_ISA.moreOptions}
            testID="mortgage-isa-more"
          >
            <ToolInputs fields={more} onChange={change} testID="mortgage-isa-more-inputs" />
          </CollapsibleDrawer>
        </>
      }
      drawers={
        <Explainer
          title={MORTGAGE_ISA.explainerTitle}
          paragraphs={[
            tool.showSooner
              ? `${mortgageIsaSooner(formatDuration(result.monthsShaved))} ${MORTGAGE_ISA.explainer}`
              : MORTGAGE_ISA.explainer,
          ]}
          testID="mortgage-isa-explainer"
        />
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// UK student loan

type StudentLoanKey = "salary" | "balance";

function StudentLoan({ page }: { page: Page }) {
  const [plan, setPlan] = useState<StudentLoanToolPlan>(STUDENT_LOAN_TOOL_EXAMPLE.plan);
  const [values, setValues] = useState<Record<StudentLoanKey, number | null>>({
    salary: STUDENT_LOAN_TOOL_EXAMPLE.salary,
    balance: STUDENT_LOAN_TOOL_EXAMPLE.balance,
  });
  // A plan with no published threshold for the year is refused, and a year that collects nothing
  // on the plan has no estimate either: the engine's one line stands in place of the figures.
  const { state } = useMemo(() => studentLoanTool({ plan, ...values }), [plan, values]);
  const fields: ReadonlyArray<ToolField<StudentLoanKey>> = [
    {
      key: "salary",
      label: STUDENT_LOAN.salary,
      kind: "money",
      limit: STUDENT_LOAN_TOOL_LIMITS.salary,
      value: values.salary,
    },
    {
      key: "balance",
      label: STUDENT_LOAN.balance,
      kind: "money",
      limit: STUDENT_LOAN_TOOL_LIMITS.balance,
      value: values.balance,
    },
  ];
  const inputs = (
    <>
      <FormField label={STUDENT_LOAN.plan}>
        <SelectField
          label={STUDENT_LOAN.plan}
          options={STUDENT_LOAN_PLANS}
          value={plan}
          onChange={setPlan}
          testID="student-loan-plan"
        />
      </FormField>
      <ToolInputs
        fields={fields}
        onChange={(key, value) => setValues((was) => ({ ...was, [key]: value }))}
      />
    </>
  );
  if (state.kind === "notice") {
    return (
      <ToolLayout
        page={page}
        announcement={state.notice}
        outcome={<Refusal text={state.notice} />}
        inputs={inputs}
        notice={false}
      />
    );
  }
  // The question is "paid off or written off first", so the worded answer leads; the monthly
  // repayment supports it.
  return (
    <ToolLayout
      page={page}
      announcement={studentLoanAnnouncement(state.monthlyRepayment, state.annualRepayment)}
      outcome={
        <ToolOutcome
          headline={{
            label: STUDENT_LOAN.kpiOutcome,
            value: {
              kind: "text",
              text:
                state.outcome === "nothingOwed"
                  ? STUDENT_LOAN.outcomeNothingOwed
                  : state.outcome === "repaid"
                    ? STUDENT_LOAN.outcomeRepaid
                    : studentLoanWrittenOff(state.writeOffYears),
            },
            caption:
              state.outcome === "nothingOwed"
                ? STUDENT_LOAN.reasonNothingOwed
                : state.outcome === "repaid"
                  ? STUDENT_LOAN.reasonRepaid
                  : STUDENT_LOAN.reasonWrittenOff,
          }}
          supporting={[
            {
              label: STUDENT_LOAN.kpiMonth,
              value: { kind: "money", amount: state.monthlyRepayment },
              caption: STUDENT_LOAN.kpiMonthSubtext,
            },
          ]}
        />
      }
      inputs={inputs}
      drawers={
        <Explainer
          title={STUDENT_LOAN.explainerTitle}
          paragraphs={[
            `${studentLoanRate(state.ratePercent, state.threshold)} ${studentLoanAssumptions(state.interestPercent, state.writeOffYears)}`,
          ]}
          testID="student-loan-explainer"
        />
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Student loan or pension (closed until STUDENT_LOAN_PENSION_SWITCH opens it)

type LoanOrPensionKey = "salary" | "balance" | "monthly";

/**
 * Web's `StudentLoanPensionCalculator`: the same engine tool and words. The two sides are two lists
 * of the same rows in the same style, one under the other, since a row's second figure is drawn
 * smaller than its first and would give one side less weight (advice policy R1).
 */
function StudentLoanOrPension({ page }: { page: Page }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [values, setValues] = useState<StudentLoanPensionInput>(STUDENT_LOAN_PENSION_EXAMPLE);
  const set = (change: Partial<StudentLoanPensionInput>) =>
    setValues((was) => ({ ...was, ...change }));
  const { year, banner, state } = useMemo(() => studentLoanPensionTool(values), [values]);
  const field = (key: LoanOrPensionKey, label: string): ToolField<LoanOrPensionKey> => ({
    key,
    label,
    kind: "money",
    limit: STUDENT_LOAN_PENSION_LIMITS[key],
    value: values[key],
  });
  const inputs = (
    <>
      <FormField label={STUDENT_LOAN_PENSION.plan}>
        <SelectField
          label={STUDENT_LOAN_PENSION.plan}
          options={STUDENT_LOAN_PLANS}
          value={values.plan}
          onChange={(plan) => set({ plan })}
          testID="loan-pension-plan"
        />
      </FormField>
      {values.plan === "postgrad" ? null : (
        <Switch
          label={STUDENT_LOAN_PENSION.alsoPostgrad}
          value={values.alsoPostgrad}
          onValueChange={(alsoPostgrad) => set({ alsoPostgrad })}
          testID="loan-pension-postgrad"
        />
      )}
      <ToolInputs
        fields={[
          field("salary", STUDENT_LOAN_PENSION.salary),
          field("balance", STUDENT_LOAN_PENSION.balance),
          field("monthly", STUDENT_LOAN_PENSION.monthly),
        ]}
        onChange={(key, value) => set({ [key]: value })}
      />
      <FormField label={STUDENT_LOAN_PENSION.region}>
        <SelectField
          label={STUDENT_LOAN_PENSION.region}
          options={REGION_OPTIONS}
          value={values.region}
          onChange={(region) => set({ region })}
          testID="loan-pension-region"
        />
      </FormField>
    </>
  );
  if (state.kind !== "estimate") {
    const notice = studentLoanPensionNotice(state) ?? "";
    return (
      <ToolLayout
        page={page}
        announcement={notice}
        outcome={
          <View style={styles.outcome}>
            <View style={styles.badge}>
              <StatusBadge label={asAtTaxYear(year)} testID="loan-pension-year" />
            </View>
            <Refusal text={notice} />
          </View>
        }
        inputs={inputs}
        notice={false}
      />
    );
  }
  const rows = studentLoanPensionRows(state);
  const sides = [
    { id: "loan", title: STUDENT_LOAN_PENSION.loan, lines: STUDENT_LOAN_PAYMENT_LINES },
    { id: "pension", title: STUDENT_LOAN_PENSION.pension, lines: STUDENT_LOAN_PENSION_LINES },
  ] as const;
  return (
    <ToolLayout
      page={page}
      announcement={studentLoanPensionAnnouncement(state)}
      noticeLead={state.unverified ? UNVERIFIED_LEAD : undefined}
      outcome={
        <View style={styles.outcome}>
          <View style={styles.badge}>
            <StatusBadge label={asAtTaxYear(year)} testID="loan-pension-year" />
          </View>
          {banner.show ? (
            <TaxRatesStatusBanner
              rates={{
                calendarYear: banner.calendarYear,
                ratesYear: year,
                isFallback: banner.isFallback,
                kind: banner.kind,
              }}
            />
          ) : null}
          <ToolOutcome
            headline={{
              label: STUDENT_LOAN_PENSION.lessTakeHome,
              value: { kind: "money", amount: state.loan.lessTakeHome },
              caption: STUDENT_LOAN_PENSION.lessTakeHomeNote,
            }}
          />
        </View>
      }
      inputs={inputs}
      drawers={
        <>
          {sides.map((side) => (
            <View key={side.id} style={styles.paragraphs}>
              <DataList
                caption={side.title}
                captionHeading
                rows={rows.map((row) => ({
                  id: row.id,
                  label: row.label,
                  figure: row[side.id],
                }))}
                testID={`loan-pension-${side.id}`}
              />
              {side.lines.map((line) => (
                <Text key={line} textStyle="body.sm" color="secondary" tabular>
                  {line}
                </Text>
              ))}
            </View>
          ))}
          <Explainer
            title={STUDENT_LOAN_PENSION.working}
            paragraphs={studentLoanPensionWorking(state)}
            testID="loan-pension-working"
          />
        </>
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Tax on rental income under Section 24

type Section24Key =
  | "rentalIncome"
  | "mortgageInterest"
  | "otherIncome"
  | "allowableExpenses"
  | "broughtForward";

function Section24({ page }: { page: Page }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [values, setValues] = useState<Record<Section24Key, number | null>>({
    rentalIncome: SECTION24_TOOL_EXAMPLE.rentalIncome,
    mortgageInterest: SECTION24_TOOL_EXAMPLE.mortgageInterest,
    otherIncome: SECTION24_TOOL_EXAMPLE.otherIncome,
    allowableExpenses: SECTION24_TOOL_EXAMPLE.allowableExpenses,
    broughtForward: SECTION24_TOOL_EXAMPLE.broughtForward,
  });
  const tool = useMemo(() => section24Tool(values), [values]);
  const change = (key: Section24Key, value: number | null) =>
    setValues((was) => ({ ...was, [key]: value }));
  const field = (key: Section24Key, label: string, hint?: string): ToolField<Section24Key> => ({
    key,
    label,
    hint,
    kind: "money",
    limit: SECTION24_TOOL_LIMITS[key],
    value: values[key],
  });
  return (
    <ToolLayout
      page={page}
      announcement={section24Announcement(tool.tax, tool.cashLeft)}
      noticeLead={UNVERIFIED_LEAD}
      outcome={
        <View style={styles.outcome}>
          {/* Can be below zero: a landlord can owe tax and still make a cash loss. A minus sign in
              the default ink, never red. */}
          <ToolOutcome
            headline={{
              label: SECTION24.kpiTax,
              value: { kind: "money", amount: tool.tax },
              caption: SECTION24.kpiTaxSubtext,
            }}
            supporting={[
              {
                label: SECTION24.kpiCash,
                value: { kind: "money", amount: tool.cashLeft },
                caption: SECTION24.kpiCashSubtext,
              },
              {
                label: SECTION24.kpiRate,
                value: { kind: "percent", percent: tool.effectiveTaxRate },
                caption: SECTION24.kpiRateSubtext,
              },
            ]}
          />
          {tool.showCarriedForward ? (
            <Text textStyle="body.sm" color="secondary" tabular testID="section-24-carried-forward">
              {section24CarriedForward(tool.carriedForward)}
            </Text>
          ) : null}
        </View>
      }
      inputs={
        <>
          <ToolInputs
            fields={[
              field("rentalIncome", SECTION24.rentalIncome),
              field("mortgageInterest", SECTION24.mortgageInterest),
              field("otherIncome", SECTION24.otherIncome, SECTION24.otherIncomeHelper),
            ]}
            onChange={change}
          />
          {/* The figures live here, so closing a drawer keeps them. */}
          <CollapsibleDrawer
            label={SECTION24.otherCosts}
            openLabel={SECTION24.otherCosts}
            testID="section-24-costs"
          >
            <ToolInputs
              fields={[field("allowableExpenses", SECTION24.allowableExpenses)]}
              onChange={change}
              testID="section-24-costs-inputs"
            />
          </CollapsibleDrawer>
          <CollapsibleDrawer
            label={SECTION24.broughtForwardDrawer}
            openLabel={SECTION24.broughtForwardDrawer}
            testID="section-24-brought-forward"
          >
            <ToolInputs
              fields={[
                field("broughtForward", SECTION24.broughtForward, SECTION24.broughtForwardHelper),
              ]}
              onChange={change}
              testID="section-24-brought-forward-inputs"
            />
          </CollapsibleDrawer>
        </>
      }
      drawers={
        <Explainer
          title={SECTION24.explainerTitle}
          paragraphs={[SECTION24.explainer, SECTION24.explainerMethod, SECTION24.explainerLoss]}
          testID="section-24-explainer"
        />
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Income above £100,000 (pensions and the Personal Allowance)

type TaxTrapKey = "grossIncome" | "contribution" | "taxableBenefits" | "giftAid";

const REGION_OPTIONS: ReadonlyArray<{ value: UkTaxRegion; label: string }> = [
  { value: "ENGLAND_NI_WALES", label: TAX_TRAP_REGIONS.ENGLAND_NI_WALES },
  { value: "SCOTLAND", label: TAX_TRAP_REGIONS.SCOTLAND },
];

const isNamedAssumption = (code: string): code is TaxAssumptionCode => code in TAX_ASSUMPTIONS;

/** "62%", or "42.5%" when the share is not whole (the engine's `percentFractionDigits`). */
const share = (pct: number) => formatPercent(pct, { fractionDigits: percentFractionDigits(pct) });

function TaxTrap({ page }: { page: Page }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [values, setValues] = useState<Record<TaxTrapKey, number | null>>({
    grossIncome: TAX_TRAP_EXAMPLE.grossIncome,
    contribution: TAX_TRAP_EXAMPLE.contribution,
    taxableBenefits: 0,
    giftAid: 0,
  });
  const [region, setRegion] = useState<UkTaxRegion>(TAX_TRAP_EXAMPLE.region);
  // Refused: Scotland in a year with no Scottish rates (never carried forward), or more tax than
  // the pay left to take it from.
  const tool = useMemo(() => taxTrapTool({ ...values, region }), [values, region]);
  const { refusal, change, nextBefore, nextAfter } = tool;
  const { before, after } = change;
  const fields: ReadonlyArray<ToolField<TaxTrapKey>> = [
    {
      key: "grossIncome",
      label: TAX_TRAP.grossIncome,
      kind: "money",
      limit: TAX_TRAP_LIMITS.grossIncome,
      value: values.grossIncome,
    },
    {
      // The engine's input ceiling, or the pay if that is lower; not an allowance. The field
      // shows the contribution worked out, as web's slider, and stays blank while blank.
      key: "contribution",
      label: TAX_TRAP.contribution,
      hint: TAX_TRAP.contributionHelp,
      kind: "money",
      limit: { ...TAX_TRAP_LIMITS.contribution, max: tool.maxContribution },
      value: values.contribution === null ? null : tool.sacrifice,
    },
  ];
  const moreFields: ReadonlyArray<ToolField<TaxTrapKey>> = [
    {
      key: "taxableBenefits",
      label: TAX_TRAP_MORE.taxableBenefits,
      hint: TAX_TRAP_MORE.taxableBenefitsHelp,
      kind: "money",
      limit: TAX_TRAP_LIMITS.taxableBenefits,
      value: values.taxableBenefits,
    },
    {
      key: "giftAid",
      label: TAX_TRAP_MORE.giftAid,
      hint: TAX_TRAP_MORE.giftAidHelp,
      kind: "money",
      limit: TAX_TRAP_LIMITS.giftAid,
      value: values.giftAid,
    },
  ];
  const inputs = (
    <>
      <ToolInputs
        fields={fields}
        onChange={(key, value) => setValues((was) => ({ ...was, [key]: value }))}
      />
      <FormField label={TAX_TRAP.region}>
        <SelectField
          label={TAX_TRAP.region}
          options={REGION_OPTIONS}
          value={region}
          onChange={setRegion}
          testID="tax-trap-region"
        />
      </FormField>
      <CollapsibleDrawer
        label={TAX_TRAP_MORE.drawer}
        openLabel={TAX_TRAP_MORE.drawer}
        testID="tax-trap-more"
      >
        <ToolInputs
          fields={moreFields}
          onChange={(key, value) => setValues((was) => ({ ...was, [key]: value }))}
        />
      </CollapsibleDrawer>
    </>
  );
  if (refusal) {
    return (
      <ToolLayout
        page={page}
        announcement={refusal.notice}
        outcome={
          <View style={styles.outcome}>
            <View style={styles.badge}>
              <StatusBadge label={asAtTaxYear(tool.year)} testID="tax-trap-year" />
            </View>
            <Refusal text={refusal.notice} />
          </View>
        }
        inputs={inputs}
        notice={false}
      />
    );
  }
  const assumptions = after.assumptions.filter(
    (a): a is { code: TaxAssumptionCode; unverified: boolean } => isNamedAssumption(a.code),
  );
  const factRows = [
    {
      id: "ani",
      label: TAX_TRAP.factAdjustedNetIncome,
      before: formatWholePounds(before.adjustedNetIncome),
      after: formatWholePounds(after.adjustedNetIncome),
    },
    {
      id: "pa",
      label: TAX_TRAP.factPersonalAllowance,
      before: formatWholePounds(before.personalAllowance),
      after: formatWholePounds(after.personalAllowance),
    },
    {
      id: "takeHome",
      label: TAX_TRAP.factTakeHome,
      before: formatWholePounds(before.takeHome),
      after: formatWholePounds(after.takeHome),
    },
    {
      id: "next",
      label: TAX_TRAP.factNextThousand,
      before: share(nextBefore.effectiveMarginalRatePct),
      after: share(nextAfter.effectiveMarginalRatePct),
    },
    {
      id: "share",
      label: TAX_TRAP_MORE.factShare,
      before: share(0),
      after: share(tool.contributionSharePercent),
    },
  ];
  const { reach } = tool;
  return (
    <ToolLayout
      page={page}
      announcement={
        tool.announcement
          ? taxTrapAnnouncement(
              tool.announcement.contribution,
              tool.announcement.takeHomeChange,
              tool.announcement.reachesPension,
            )
          : undefined
      }
      // For an unverified estimate the one notice leads with the full sentence; no badge repeats it.
      noticeLead={tool.unverified ? UNVERIFIED_LEAD : undefined}
      outcome={
        <View style={styles.outcome}>
          <View style={styles.badge}>
            <StatusBadge label={asAtTaxYear(before.ratesYear)} testID="tax-trap-year" />
          </View>
          {/* Only for a fallback or provisional year, so a normal year still shows one notice. */}
          {tool.banner.show ? (
            <TaxRatesStatusBanner
              rates={{
                calendarYear: tool.banner.calendarYear,
                ratesYear: before.ratesYear,
                isFallback: tool.banner.isFallback,
                kind: tool.banner.kind,
              }}
            />
          ) : null}
          {/* One outcome and one supporting figure; the Personal Allowance and the before and
              after figures are in the details. */}
          <ToolOutcome
            headline={{
              label: tool.takeHome.down
                ? TAX_TRAP.kpiTakeHomeReduction
                : TAX_TRAP.kpiTakeHomeChange,
              value: { kind: "money", amount: tool.takeHome.amount },
              caption: tool.hasContribution ? TAX_TRAP.kpiTakeHomeSubtext : TAX_TRAP.noContribution,
            }}
            supporting={[
              {
                label: tool.taxAndNi.down
                  ? TAX_TRAP.kpiTaxAndNiReduction
                  : TAX_TRAP.kpiTaxAndNiChange,
                value: { kind: "money", amount: tool.taxAndNi.amount },
                caption: tool.hasContribution
                  ? TAX_TRAP.kpiTaxAndNiSubtext
                  : TAX_TRAP.noContributionTaxAndNi,
              },
            ]}
          />
        </View>
      }
      inputs={inputs}
      drawers={
        <CollapsibleDrawer
          label={TAX_TRAP.details}
          openLabel={TAX_TRAP.details}
          testID="tax-trap-details"
        >
          <View style={styles.paragraphs}>
            <Text textStyle="body.sm" color="secondary" tabular testID="tax-trap-fact-line">
              {taxTrapFactLine(tool.taperStart)}
            </Text>
            <DataList
              caption={TAX_TRAP.factsCaption}
              rows={factRows.map((row) => ({
                id: row.id,
                label: row.label,
                figure: row.before,
                spoken: `${TAX_TRAP.beforeColumn} ${row.before}`,
                detail: { label: TAX_TRAP.afterColumn, figure: row.after },
              }))}
              testID="tax-trap-facts"
            />
            {reach.kind === "estimate" ? (
              <>
                <Text textStyle="label.md" accessibilityRole="header" tabular>
                  {taxTrapReachTitle(tool.taperStart)}
                </Text>
                <DataList
                  rows={[
                    {
                      id: "contribution",
                      label: TAX_TRAP_MORE.reachContribution,
                      figure: formatWholePounds(reach.contribution),
                    },
                    {
                      id: "share",
                      label: TAX_TRAP_MORE.reachShare,
                      figure: share(reach.sharePercent),
                    },
                    {
                      id: "takeHome",
                      label: TAX_TRAP_MORE.reachTakeHome,
                      figure: formatWholePounds(reach.takeHomeReduction),
                    },
                  ]}
                  testID="tax-trap-reach"
                />
                <Text textStyle="body.sm" color="secondary" tabular>
                  {taxTrapAnnualAllowance(tool.pensionAnnualAllowance)}
                </Text>
              </>
            ) : (
              <Text textStyle="body.sm" color="secondary" tabular testID="tax-trap-reach">
                {reach.kind === "notAbove"
                  ? taxTrapReachNotAbove(reach.adjustedNetIncome, tool.taperStart)
                  : taxTrapReachOverLimit(reach.maxContribution, tool.taperStart)}
              </Text>
            )}
            <Text textStyle="body.sm" color="secondary" tabular testID="tax-trap-taper-note">
              {taxTrapTaperNote(tool.taperStart, tool.taperEnd)}
            </Text>
            <Text textStyle="label.md" accessibilityRole="header">
              {TAX_TRAP.childcareHeading}
            </Text>
            <Text textStyle="body.sm" color="secondary" tabular testID="tax-trap-childcare-status">
              {taxTrapChildcareStatus(
                after.adjustedNetIncome,
                tool.childcareOver,
                TAX_TRAP_CHILDCARE_LIMIT,
              )}
            </Text>
            <Text textStyle="body.sm" color="secondary" tabular>
              {taxTrapChildcareNote(TAX_TRAP_CHILDCARE_LIMIT)}
            </Text>
            <View style={styles.guide}>
              <Button
                label={TAX_TRAP_CHILDCARE_LINK}
                variant="link"
                size="sm"
                accessibilityRole="link"
                testID="tax-trap-childcare-link"
                onPress={() => void Linking.openURL(TAX_TRAP_CHILDCARE_URL)}
              />
            </View>
            {assumptions.length > 0 ? (
              <>
                <Text textStyle="label.md" accessibilityRole="header">
                  {TAX_TRAP.assumptionsHeading}
                </Text>
                {assumptions.map((a) => (
                  <Text key={a.code} textStyle="body.sm" color="secondary">
                    {a.unverified
                      ? `${TAX_ASSUMPTIONS[a.code]} ${NOT_CONFIRMED}`
                      : TAX_ASSUMPTIONS[a.code]}
                  </Text>
                ))}
                {tool.inputs.taxableBenefits > 0 ? (
                  <Text textStyle="body.sm" color="secondary">
                    {TAX_TRAP_MORE.benefitsWorking}
                  </Text>
                ) : null}
                {tool.inputs.giftAid > 0 ? (
                  <Text textStyle="body.sm" color="secondary" tabular>
                    {taxTrapGiftAidWorking(tool.giftAidGrossUp)}
                  </Text>
                ) : null}
              </>
            ) : null}
          </View>
        </CollapsibleDrawer>
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// What you keep from a pay rise (the next £1,000)

type PayRiseKey = "grossPay" | "bonus" | "pensionAmount" | "children" | "extraPension";

/** Web's order (`EXPLORER_COPY.pensionMethodOptions`). */
const PENSION_METHODS: ReadonlyArray<PayRisePensionMethod> = [
  "none",
  "salary-sacrifice",
  "net-pay",
  "relief-at-source",
];
const PENSION_METHOD_OPTIONS = PENSION_METHODS.map((value) => ({
  value,
  label: PAY_RISE_PENSION_METHODS[value],
}));

/** Web's list: the latest year first. */
const TAX_YEAR_OPTIONS = [...SUPPORTED_UK_TAX_YEARS]
  .reverse()
  .map((year) => ({ value: year, label: year }));

/** Web's `pensionAmountLabel`: for relief at source the amount is what the person pays. */
const pensionAmountLabel = (method: PayRisePensionMethod) =>
  method === "relief-at-source" ? PAY_RISE.pensionAmountReliefAtSource : PAY_RISE.pensionAmount;

/** A handed-over figure that is not a finite number reads 0. */
const finiteOrZero = (n: number) => (Number.isFinite(n) ? n : 0);

/** The saved salary as the tool reads it: 0 when it is missing or not a number. */
const savedSalary = (saved: PayRiseSaved) => finiteOrZero(saved.salary);

/** Where the pay rise tool starts, and whether that is the saved pay Pay handed over. */
interface PayRiseStart {
  values: PayRiseValues;
  fromPay: boolean;
}

/** The seeded figures that have input limits. */
const PAY_RISE_SEED_KEYS = ["grossPay", "bonus", "pensionAmount", "extraPension"] as const;

/**
 * The values the tool starts from, and whether they are the saved pay Pay hands over: web's
 * examples, or the engine's from the saved pay. If any seed would go past what a person could
 * type (`PAY_RISE_LIMITS`), the hand-over is not used at all, since holding one figure at its
 * limit would leave the others worked from the unheld salary (£400,000 at 10% would seed
 * £150,000 pay with £40,000 pension). A saved salary of 0 or not a number seeds web's example pay,
 * so the from-Pay line does not show. A tax year the tool does not list falls back to the
 * example's.
 */
function payRiseStart(fromPay: PayRiseSaved | undefined): PayRiseStart {
  const example = payRiseExampleValues();
  if (!fromPay) {
    return { values: example, fromPay: false };
  }
  const seeded = payRiseSavedValues({
    ...fromPay,
    salary: savedSalary(fromPay),
    pensionPercent: finiteOrZero(fromPay.pensionPercent),
  });
  const withinLimits = PAY_RISE_SEED_KEYS.every((key) => {
    const value = seeded[key];
    return Number.isFinite(value) && holdAtLimit(value, PAY_RISE_LIMITS[key]) === value;
  });
  if (!withinLimits) {
    return { values: example, fromPay: false };
  }
  return {
    values: {
      ...seeded,
      taxYear: (SUPPORTED_UK_TAX_YEARS as ReadonlyArray<string>).includes(seeded.taxYear)
        ? seeded.taxYear
        : example.taxYear,
    },
    fromPay: savedSalary(fromPay) > 0,
  };
}

/**
 * Web's `MarginalRateExplorerStandalone` with `TakeHomeDeltaPanel`: take-home from the next £1,000,
 * the deductions list, the extra pension sentence and the left-out loan line, from web's examples,
 * or from the saved pay Pay hands over (ruling 6). No chart: web has none either (owner, 18 December
 * 2026), and the page's one website link is the guide, as on every tool.
 * Scotland in a year with no Scottish rates shows the engine's line in place of every figure.
 */
function PayRise({
  page,
  fromPay,
  householdHigherIncome,
  incomeComparison,
}: {
  page: Page;
  fromPay?: PayRiseSaved;
  householdHigherIncome: HouseholdHigherIncome | null;
  incomeComparison: IncomeComparisonSharingProps | null;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // Read once: the hand-over only seeds the tool, as web's `useScenarioState` seeds its values.
  // The line says the tool starts from saved pay only when the saved pay was used.
  const [{ values: start, fromPay: startsFromPay }] = useState(() => payRiseStart(fromPay));
  const [typed, setTyped] = useState<Record<PayRiseKey, number | null>>({
    grossPay: start.grossPay,
    bonus: start.bonus,
    pensionAmount: start.pensionAmount,
    children: start.children,
    extraPension: start.extraPension,
  });
  const [region, setRegion] = useState<UkTaxRegion>(start.region);
  const [pensionMethod, setPensionMethod] = useState<PayRisePensionMethod>(start.pensionMethod);
  const [studentLoans, setStudentLoans] = useState(start.studentLoans);
  const [childBenefit, setChildBenefit] = useState(start.childBenefit);
  const [taxYear, setTaxYear] = useState(start.taxYear);
  // Once opened, the extra pension field stays, even blank or at £0 (web keeps its slider).
  const [pensionOpen, setPensionOpen] = useState(start.extraPension > 0);
  const values = useMemo<PayRiseValues>(
    () => ({
      grossPay: floorAtZero(typed.grossPay),
      bonus: floorAtZero(typed.bonus),
      region,
      pensionMethod,
      pensionAmount: floorAtZero(typed.pensionAmount),
      studentLoans,
      childBenefit,
      children: floorAtZero(typed.children),
      taxYear,
      extraPension: floorAtZero(typed.extraPension),
    }),
    [typed, region, pensionMethod, studentLoans, childBenefit, taxYear],
  );
  // Who claims Child Benefit stays on this screen only (DECISIONS E25 D4): never sent or stored.
  const [iClaim, setIClaim] = useState(false);
  const household = childBenefit ? householdHigherIncome : null;
  const claimantIsHigherEarner =
    household === null ? undefined : coupleHicbcLiableIsViewer(household, iClaim);
  const tool = useMemo(
    () =>
      payRiseTool(
        values,
        undefined,
        claimantIsHigherEarner === undefined ? {} : { claimantIsHigherEarner },
      ),
    [values, claimantIsHigherEarner],
  );
  const { refusal, delta, pension, plansForYear, loanLeftOut } = tool;
  const change = (key: PayRiseKey, value: number | null) =>
    setTyped((was) => ({ ...was, [key]: value }));
  const selectedPlans = parseStudentLoanPlans(studentLoans);
  const togglePlan = (plan: string, on: boolean) => {
    const next = new Set<string>(selectedPlans);
    if (on) {
      next.add(plan);
    } else {
      next.delete(plan);
    }
    setStudentLoans(joinStudentLoanPlans(next));
  };
  const field = (
    key: PayRiseKey,
    label: string,
    kind: "money" | "whole" = "money",
  ): ToolField<PayRiseKey> => ({
    key,
    label,
    kind,
    limit: PAY_RISE_LIMITS[key],
    value: typed[key],
  });

  const inputs = (
    <>
      {startsFromPay ? (
        <Text textStyle="body.sm" color="secondary" testID="pay-rise-from-pay">
          {PAY_RISE_FROM_PAY}
        </Text>
      ) : null}
      <ToolInputs
        fields={[field("grossPay", PAY_RISE.grossPay), field("bonus", PAY_RISE.bonus)]}
        onChange={change}
      />
      {/* Every input past the first two, as web's drawer; the figures live here, so closing it
          keeps them. */}
      <CollapsibleDrawer
        label={PAY_RISE.moreDetails}
        openLabel={PAY_RISE.moreDetails}
        testID="pay-rise-options"
      >
        <View style={styles.paragraphs}>
          <FormField label={PAY_RISE.region}>
            <SelectField
              label={PAY_RISE.region}
              options={REGION_OPTIONS}
              value={region}
              onChange={setRegion}
              testID="pay-rise-region"
            />
          </FormField>
          <FormField label={PAY_RISE.pensionMethod}>
            <SelectField
              label={PAY_RISE.pensionMethod}
              options={PENSION_METHOD_OPTIONS}
              value={pensionMethod}
              onChange={setPensionMethod}
              testID="pay-rise-pension-method"
            />
          </FormField>
          {pensionMethod === "none" ? null : (
            <ToolInputs
              fields={[field("pensionAmount", pensionAmountLabel(pensionMethod))]}
              onChange={change}
            />
          )}
          <Text textStyle="label.md" accessibilityRole="header">
            {PAY_RISE.studentLoans}
          </Text>
          {/* Only the plans with a published threshold for the year (the engine's list). */}
          {plansForYear.map((plan) => (
            <Switch
              key={plan}
              label={PAY_RISE_PLAN_LABELS[plan]}
              value={selectedPlans.includes(plan)}
              onValueChange={(on) => togglePlan(plan, on)}
              testID={`pay-rise-loan-${plan}`}
            />
          ))}
          <Switch
            label={PAY_RISE.childBenefit}
            value={childBenefit}
            onValueChange={setChildBenefit}
            testID="pay-rise-child-benefit"
          />
          {childBenefit ? (
            <ToolInputs
              fields={[field("children", PAY_RISE.children, "whole")]}
              onChange={change}
            />
          ) : null}
          {household === null ? null : (
            <View style={styles.paragraphs} testID="pay-rise-household-child-benefit">
              <Text textStyle="body.sm" color="secondary">
                {PAY_RISE_HOUSEHOLD[household]}
              </Text>
              {household === "equal" ? (
                <Switch
                  label={PAY_RISE_HOUSEHOLD.iClaim}
                  value={iClaim}
                  onValueChange={setIClaim}
                  testID="pay-rise-i-claim"
                />
              ) : null}
              <Text textStyle="body.sm" color="secondary">
                {PAY_RISE_HOUSEHOLD.savedSalaries}
              </Text>
              <Text textStyle="body.sm" color="secondary">
                {PAY_RISE_HOUSEHOLD.partnersOnly}
              </Text>
            </View>
          )}
          {childBenefit && incomeComparison ? (
            <IncomeComparisonSharing {...incomeComparison} />
          ) : null}
          <FormField label={PAY_RISE.taxYear}>
            <SelectField
              label={PAY_RISE.taxYear}
              options={TAX_YEAR_OPTIONS}
              value={tool.year}
              onChange={setTaxYear}
              testID="pay-rise-tax-year"
            />
          </FormField>
          {pensionOpen ? (
            <ToolInputs fields={[field("extraPension", PAY_RISE.extraPension)]} onChange={change} />
          ) : (
            <Button
              label={PAY_RISE.modelPension}
              variant="secondary"
              size="sm"
              style={styles.guide}
              testID="pay-rise-model-pension"
              onPress={() => {
                setPensionOpen(true);
                if (values.extraPension === 0) {
                  change("extraPension", PAY_RISE_EXTRA_PENSION_START);
                }
              }}
            />
          )}
        </View>
      </CollapsibleDrawer>
    </>
  );

  if (refusal) {
    // Refused, never carried forward: the tax year and the engine's line, no figure, no notice.
    return (
      <ToolLayout
        page={page}
        announcement={undefined}
        outcome={
          <View style={styles.outcome}>
            <View style={styles.badge}>
              <StatusBadge label={asAtTaxYear(tool.year)} testID="pay-rise-year" />
            </View>
            <Refusal text={refusal.notice} />
          </View>
        }
        inputs={inputs}
        notice={false}
      />
    );
  }

  const { ratesYear } = delta.before;
  // Whole pounds unless any figure in the list has pence; then every one shows pence (web's rule).
  const listDigits = penceDigits([
    delta.deltaGross,
    delta.deltaTakeHome,
    ...DEDUCTION_ROWS.map(({ key }) => delta.components[key]),
  ]);
  const rows = deductionRowsShown(DEDUCTION_ROWS, delta.components);
  const pensionFigures = pension
    ? ([values.extraPension, -pension.deltaTakeHome, pension.deltaPensionGross] as const)
    : null;
  const pensionSentence = pensionFigures
    ? payRisePensionSentence(...pensionFigures, penceDigits(pensionFigures))
    : null;
  const assumptions = (pension ? pension.after.assumptions : delta.before.assumptions).filter(
    (a): a is { code: TaxAssumptionCode; unverified: boolean } => isNamedAssumption(a.code),
  );
  return (
    <ToolLayout
      page={page}
      announcement={payRiseAnnouncement(delta.deltaTakeHome, tool.takeHomeDigits)}
      noticeLead={tool.unverified ? UNVERIFIED_LEAD : undefined}
      outcome={
        <View style={styles.outcome}>
          <View style={styles.badge}>
            <StatusBadge label={asAtTaxYear(ratesYear)} testID="pay-rise-year" />
          </View>
          {/* Draws nothing when the rates are the calendar year's confirmed ones. */}
          <TaxRatesStatusBanner
            rates={{
              calendarYear: tool.banner.calendarYear,
              ratesYear,
              isFallback: tool.banner.isFallback,
              kind: tool.banner.kind,
            }}
          />
          <ToolOutcome
            headline={{
              label: PAY_RISE.kpiNextThousand,
              value: {
                kind: "money",
                amount: delta.deltaTakeHome,
                fractionDigits: tool.takeHomeDigits,
              },
              caption: PAY_RISE.kpiNextThousandSubtext,
            }}
          />
          {loanLeftOut ? (
            <Text textStyle="body.sm" color="secondary" tabular testID="pay-rise-loan-left-out">
              {loanLeftOut}
            </Text>
          ) : null}
        </View>
      }
      inputs={inputs}
      drawers={
        <>
          <CollapsibleDrawer
            label={DEDUCTIONS.tableCaption}
            openLabel={DEDUCTIONS.tableCaption}
            testID="pay-rise-deductions"
          >
            <DataList
              rows={rows.map(({ key, label }) => ({
                id: key,
                label,
                figure: formatPounds(delta.components[key], listDigits),
              }))}
              testID="pay-rise-deductions-list"
            />
          </CollapsibleDrawer>
          {pensionSentence ? (
            <Text textStyle="body.sm" color="secondary" tabular testID="pay-rise-pension">
              {pensionSentence}
            </Text>
          ) : null}
          {assumptions.length > 0 ? (
            <CollapsibleDrawer
              label={DEDUCTIONS.assumptionsHeading}
              openLabel={DEDUCTIONS.assumptionsHeading}
              testID="pay-rise-assumptions"
            >
              <View style={styles.paragraphs}>
                {assumptions.map((a) => (
                  <Text key={a.code} textStyle="body.sm" color="secondary">
                    {a.unverified
                      ? `${TAX_ASSUMPTIONS[a.code]} ${NOT_CONFIRMED}`
                      : TAX_ASSUMPTIONS[a.code]}
                  </Text>
                ))}
              </View>
            </CollapsibleDrawer>
          ) : null}
        </>
      }
    />
  );
}
