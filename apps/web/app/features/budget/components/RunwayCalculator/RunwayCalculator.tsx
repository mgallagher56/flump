import {
  clampRunwayCut,
  clampRunwayLump,
  runwayIllustration,
  runwaySetup,
} from "@flump/finance-engine";
import type { Figure, MonthsOfCover } from "@flump/finance-engine";
import {
  CurrencyInput,
  FormField,
  InfoTip,
  Money,
  ProjectionNotice,
  ResultBlock,
  ScenarioZone,
} from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import type { BudgetEntry } from "~/types/budget";
import {
  breathingRoomPhrase,
  describeBreathingRoom,
  MONEY_TO_DRAW_ON_LABEL,
  DRAWN_A_MONTH_LABEL,
  SPENDING_A_MONTH_LABEL,
} from "~/utils/breathingRoom";
import { buildWorkspacePicture } from "~/utils/financialPicture";
import type { RunwayScenario } from "~/utils/runwayStorage";
import { controlsStack, resultFigure, zoneSummary } from "./RunwayCalculator.styles";

interface Account {
  id: string;
  name: string;
  type: string;
  balance: number;
  currency: string;
}

interface AccountDetail {
  account_id: string;
  month: number;
  year: number;
  value: number;
}

export interface RunwayCalculatorProps {
  entries: Array<BudgetEntry>;
  accounts: Array<Account>;
  accountDetails: Array<AccountDetail>;
  /**
   * Breathing room from saved data (`monthsOfCover`), from the engine's financial picture (E23). The illustration
   * starts from it. The saved figure itself is shown by `BreathingRoom`, in its own section: this
   * zone never shows a saved figure (STYLE-GUIDE 12.5). Built from the props when not given.
   */
  baseline?: Figure<MonthsOfCover>;
  /**
   * Session-only scenario inputs (a lump sum and a spending reduction). Held by the container so
   * they survive tab switches and clear on reload. Never saved, never read by a headline.
   */
  scenario?: RunwayScenario | null;
  onScenarioChange?: (scenario: RunwayScenario) => void;
  /**
   * Puts the zone inside a drawer that starts closed. Only for a page that shows the saved
   * Breathing room figure above it, so the page's figure stays in view while the zone is shut.
   */
  collapsible?: boolean;
  /** The zone's heading level: h3 inside the "How long your money lasts" section. */
  headingAs?: "h2" | "h3";
}

export const RunwayCalculator: FC<RunwayCalculatorProps> = ({
  entries,
  accounts,
  accountDetails,
  baseline: baselineProp,
  scenario,
  onScenarioChange,
  collapsible = false,
  headingAs = "h2",
}) => {
  const { formatCurrency: formatGbp } = useFormatCurrency();
  // The saved figure: the same engine selector the dashboard, Budget overview and MCP use.
  const baseline = useMemo(
    () =>
      baselineProp ??
      buildWorkspacePicture({ accounts, accountDetails, budgetEntries: entries }).monthsOfCover,
    [baselineProp, accounts, accountDetails, entries],
  );
  // The engine's setup from the saved figure. The estimate draws on the same accounts and keeps the
  // same income as the saved figure (owner, 20 Dec 2026): it only adds a lump sum or a reduction.
  const setup = useMemo(
    () => runwaySetup(baseline, entries, accounts, accountDetails),
    [baseline, entries, accounts, accountDetails],
  );
  const { saved } = setup;
  const initialScenario = scenario ?? null;
  const [severanceLump, setSeveranceLump] = useState<number>(
    () => initialScenario?.severanceLump ?? 0,
  );
  const [extraMonthlyCut, setExtraMonthlyCut] = useState<number>(
    () => initialScenario?.extraMonthlyCut ?? 0,
  );

  // Everything here is a scenario input: it goes to the container's session memory only.
  const emit = (next: Partial<RunwayScenario>) => {
    onScenarioChange?.({ severanceLump, extraMonthlyCut, ...next });
  };

  const handleSeveranceChange = (val: number) => {
    const clamped = clampRunwayLump(val);
    setSeveranceLump(clamped);
    emit({ severanceLump: clamped });
  };

  const handleExtraCutChange = (val: number) => {
    const clamped = clampRunwayCut(val);
    setExtraMonthlyCut(clamped);
    emit({ extraMonthlyCut: clamped });
  };

  const handleResetScenario = () => {
    setSeveranceLump(0);
    setExtraMonthlyCut(0);
    onScenarioChange?.({ severanceLump: 0, extraMonthlyCut: 0 });
  };

  // The illustration starts from the saved figure's own two numbers and applies only what the
  // person changed (the engine's `runwayIllustration`), so an untouched zone shows exactly the
  // saved figure.
  const {
    pool,
    monthlyBurn,
    months,
    isModified: isScenarioModified,
  } = runwayIllustration(setup, { severanceLump, extraMonthlyCut });
  // Nothing to pay each month: with a saved figure the money has no end date in this illustration;
  // with none there is nothing to show yet. Never infinity.
  const wording = months === null ? null : describeBreathingRoom(months);
  const emptyLabel = saved ? "No end date" : "Not set";
  const coverLabel = months === null ? emptyLabel : breathingRoomPhrase(months);

  const controls = (
    <div className={controlsStack()}>
      {/* The note sits behind the tip and stays in the field's description (owner item 23). */}
      <FormField
        label="Redundancy pay or lump sum"
        labelAddon={
          <InfoTip descriptionId="runway-severance-detail" term="Redundancy pay or lump sum">
            Added to what you can draw on.
          </InfoTip>
        }
      >
        {(field) => (
          <CurrencyInput
            id={field.id}
            aria-describedby={[field.describedBy, "runway-severance-detail"]
              .filter(Boolean)
              .join(" ")}
            placeholder="0"
            value={severanceLump === 0 ? null : severanceLump}
            onValueChange={(v) => handleSeveranceChange(v ?? 0)}
          />
        )}
      </FormField>
      <FormField label="Spending reduction">
        {(field) => (
          <CurrencyInput
            id={field.id}
            aria-describedby={field.describedBy}
            placeholder="0"
            value={extraMonthlyCut === 0 ? null : extraMonthlyCut}
            onValueChange={(v) => handleExtraCutChange(v ?? 0)}
          />
        )}
      </FormField>
    </div>
  );

  // The zone's one result card (E17 5A): the estimated figure, then what it draws on and what goes
  // out each month, which follows the spending reduction as it is typed (owner, 20 Dec 2026).
  const result = (
    <ResultBlock
      emptyPrompt={emptyLabel}
      figure={
        wording ? (
          <span className={resultFigure()} data-testid="runway-outcome" id="runway-outcome">
            {wording.figure}
          </span>
        ) : null
      }
      id="runway-result"
      label="Breathing room in this illustration"
      leadIn={wording?.leadIn}
      row={[
        { label: MONEY_TO_DRAW_ON_LABEL, value: <Money size="sm" value={pool} /> },
        {
          id: "runway-spending",
          // With income kept, what is paid each month is drawn from savings net of it.
          label: saved && saved.keptIncome > 0 ? DRAWN_A_MONTH_LABEL : SPENDING_A_MONTH_LABEL,
          value: <Money size="sm" value={monthlyBurn} />,
        },
      ]}
    />
  );

  const zone = (
    <ScenarioZone
      announcement={isScenarioModified ? `Breathing room, ${coverLabel}` : ""}
      // UX-GUIDELINES S5: a basis line only where it states figures or a condition. Saved, it
      // would only restate the zone, so it is left out.
      basis={
        saved ? undefined : (
          <span data-testid="runway-basis" id="runway-basis">
            Starting from your budget. Breathing room shows once it has essential spending.
          </span>
        )
      }
      collapsible={collapsible}
      headingAs={headingAs}
      isModified={isScenarioModified}
      notice={<ProjectionNotice />}
      result={result}
      intro="See how long your money would last with a lump sum or less spending."
      showLabel="Show estimate: redundancy pay, a spending cut"
      summary={
        <span className={zoneSummary()}>
          {isScenarioModified
            ? `Your illustration: Breathing room, ${coverLabel}.`
            : saved
              ? saved.keptIncome > 0
                ? `Starting from your savings of ${formatGbp(saved.liquidCash)} and ${formatGbp(saved.monthlyFromSavings)} a month drawn from them.`
                : `Starting from your savings of ${formatGbp(saved.liquidCash)} and essentials of ${formatGbp(saved.monthlyEssentials)} a month.`
              : "Starting from your budget. Breathing room shows once it has essential spending."}
        </span>
      }
      title="Estimate a change"
      onReset={handleResetScenario}
    >
      {controls}
    </ScenarioZone>
  );

  // Collapsible below the saved figure (UX S11): closed, it keeps a one-line summary.
  return zone;
};
