import {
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
  ZERO_PERCENT_EXAMPLE,
  ZERO_PERCENT_LIMITS,
  zeroPercentTool,
} from "@flump/finance-engine/calculators";
import type { DebtMethodCard, DebtMethodsRow } from "@flump/finance-engine/calculators";
import { formatDuration } from "@flump/format";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Linking, useWindowDimensions, View } from "react-native";
import { Button } from "../../components/Button";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer";
import { DataList } from "../../components/DataList";
import { DebtRowsEditor } from "../../components/DebtRowsEditor";
import { formatWholePounds } from "../../components/Money/Money";
import { ProjectionNotice } from "../../components/ProjectionNotice";
import { Screen } from "../../components/Screen";
import { Text } from "../../components/Text";
import { ToolInputs } from "../../components/ToolInputs";
import type { ToolField } from "../../components/ToolInputs/ToolInputs";
import { ToolOutcome, useSettledAnnouncement } from "../../components/ToolOutcome";
import type { ToolFigure } from "../../components/ToolOutcome/ToolOutcome";
import {
  CALCULATORS,
  DEBT_METHODS,
  dateAvalancheSooner,
  dateSnowballSooner,
  debtMethodsAnnouncement,
  MORTGAGE_ISA,
  mortgageIsaAnnouncement,
  mortgageIsaSooner,
  OVERDRAFT,
  overdraftAnnouncement,
  overdraftMonthLine,
  ZERO_PERCENT,
  ZERO_PERCENT_NOTHING_OWED_ANNOUNCEMENT,
  zeroPercentAnnouncement,
} from "../../copy/calculators";
import { OPEN_FLUMP_WEBSITE, websiteButtonName } from "../../copy/navigation";
import type { WebLink } from "../../navigation/shell";
import { findTool } from "../../navigation/toolItems";
import type { ToolSlug } from "../../navigation/toolItems";
import { useTheme } from "../../theme/ThemeProvider";
import { createStyles } from "./Calculator.styles";

export interface CalculatorProps {
  slug: ToolSlug;
  /** The tool's page on the website, with its guide and common questions (ruling 3). */
  guide: WebLink;
}

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/**
 * The outcome stays in view while the inputs scroll only when it takes under this share of the
 * screen's height (ruling 9); taller, at 200% text say, it scrolls with the page.
 */
export const PIN_SHARE = 1 / 3;

/** The tool's place on the page, handed to its layout. */
type Page = CalculatorProps;

/**
 * One calculator (E12 S14, plan 9.10f), as web's `/tools/<slug>`: the line under the title (the
 * header names the tool), the outcome above the inputs, closed drawers, the one projection notice,
 * then the website link to the tool's guide. Nothing is read, saved or sent, so there is no
 * loading, empty, error or offline state: the tools work with no connection (ruling 7). Every
 * figure, limit, starting value and state choice is the engine's
 * (`@flump/finance-engine/calculators`). The student loan, Section 24, income above £100,000 and
 * pay rise tools come in PR C and D; until then their page holds the line and the website link.
 */
export function Calculator({ slug, guide }: CalculatorProps) {
  const page: Page = { slug, guide };
  switch (slug) {
    case "uk-debt-snowball-vs-avalanche-calculator":
      return <DebtMethods page={page} />;
    case "0-percent-balance-transfer-payoff-calculator":
      return <ZeroPercent page={page} />;
    case "overdraft-cost-and-payoff-calculator":
      return <Overdraft page={page} />;
    case "mortgage-overpayment-vs-isa-calculator":
      return <MortgageOrIsa page={page} />;
    default:
      return <ToolPage page={page} />;
  }
}

/**
 * The page around a tool: the line, the outcome, the tool, the website link. The outcome is
 * measured where it is drawn; under a third of the screen it is held above the scrolling page with
 * the line over it (ruling 9), so the line is still read first as on web; otherwise both scroll in
 * their place. A move between the two mounts the outcome afresh, so its announcement is read from
 * here, which stays put: an edit that pins or unpins the outcome is still read out.
 */
function ToolPage({
  page: { slug, guide },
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
  const { height: screenHeight } = useWindowDimensions();
  const [outcomeHeight, setOutcomeHeight] = useState<number | null>(null);
  useSettledAnnouncement(announcement);
  const pinned =
    outcome !== undefined && outcomeHeight !== null && outcomeHeight < screenHeight * PIN_SHARE;
  const description = (
    <Text color="secondary" testID="calculator-description">
      {tool?.description ?? ""}
    </Text>
  );
  const measured = outcome ? (
    <View
      testID="calculator-outcome"
      onLayout={(event) => {
        const next = event.nativeEvent.layout.height;
        setOutcomeHeight((was) => (was === next ? was : next));
      }}
    >
      {outcome}
    </View>
  ) : null;
  return (
    <Screen
      edges={EDGES}
      keyboardAware
      header={
        pinned ? (
          <View style={styles.held}>
            {description}
            {measured}
          </View>
        ) : undefined
      }
      testID={`calculator-${slug}`}
    >
      {pinned ? null : (
        <>
          {description}
          {measured}
        </>
      )}
      {children}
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
    </Screen>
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
          <Text key={paragraph} textStyle="body.sm" color="secondary">
            {paragraph}
          </Text>
        ))}
      </View>
    </CollapsibleDrawer>
  );
}

/** The parts every tool has, in web's order: outcome, inputs, drawers, the one notice. */
function ToolLayout({
  page,
  outcome,
  announcement,
  inputs,
  drawers,
}: {
  page: Page;
  outcome: ReactNode;
  /** Read from the page, not the outcome, which moves when it pins (`ToolPage`). */
  announcement: string;
  inputs: ReactNode;
  drawers: ReactNode;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <ToolPage page={page} outcome={outcome} announcement={announcement}>
      <View style={styles.tool}>
        {inputs}
        <View style={styles.drawers}>{drawers}</View>
        <ProjectionNotice />
      </View>
    </ToolPage>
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
