import { persistOnboardingSeed } from "@flump/finance-engine";
import type { OnboardingSeedPayload } from "@flump/finance-engine";
import {
  floorAtZero,
  OVERDRAFT_EXAMPLE,
  OVERDRAFT_LIMITS,
  overdraftTool,
} from "@flump/finance-engine/calculators";
import { ArrowRight } from "lucide-react";
import type { FC } from "react";
import { useMemo, useState } from "react";
import { ProjectionNotice } from "../../patterns/ProjectionNotice/ProjectionNotice";
import { SimulatorSplitLayout } from "../../patterns/SimulatorSplitLayout/SimulatorSplitLayout";
import { Button } from "../../primitives/Button/Button";
import { CollapsibleDrawer } from "../../primitives/CollapsibleDrawer/CollapsibleDrawer";
import { Icon } from "../../primitives/Icon/Icon";
import { KpiCard } from "../../primitives/KpiCard/KpiCard";
import { LiveRegion } from "../../primitives/LiveRegion/LiveRegion";
import { formatMoney, Money } from "../../primitives/Money/Money";
import { SliderField } from "../../primitives/SliderField/SliderField";
import { ctaLabel } from "../ctaLabel";
import {
  overdraftContent,
  overdraftControls,
  overdraftCta,
  overdraftExplainer,
  overdraftHeader,
  overdraftIntro,
  overdraftOutcomes,
  overdraftRoot,
  overdraftTitle,
} from "./OverdraftCostCalculator.styles";

/** Every user-facing string, in one place (COPY-AUDIT, PR 10, overdraft rows). */
export const OVERDRAFT_COPY = {
  title: "Arranged overdraft cost calculator",
  intro: "Estimate a year's interest on an arranged overdraft from the balance and rate you enter.",
  balance: "Average amount overdrawn",
  rate: "Overdraft interest rate (EAR)",
  rateHelp: "The equivalent annual rate (EAR) shown in your banking app or on your statement.",
  kpiYear: "Estimated interest a year",
  /** Follows the monthly figure in the line under the headline: "£40 a month, charged to ...". */
  monthLine: "a month, charged to your current account.",
  explainerTitle: "How overdraft interest works",
  explainer:
    "An arranged overdraft has no fixed end date. Interest is charged for as long as the account is overdrawn, and stops on any amount that is paid off.",
  controlsLabel: "Overdraft details",
  contentLabel: "Estimated overdraft interest",
} as const;

export const OVERDRAFT_DEFAULT_CTA = "Continue to sign up";

const money = (n: number) => formatMoney(n).text;

/** Spoken after inputs settle (COPY-AUDIT row for the live region). */
export const overdraftAnnouncement = (annual: string) =>
  `Illustration: estimated overdraft interest ${annual} a year`;

/** What the button pre-fills for sign-up: only the balance the visitor entered. */
export type OverdraftSeedPayload = OnboardingSeedPayload & {
  mode: "DEBT";
  totalUnsecuredDebt: number;
};

export interface OverdraftCostCalculatorProps {
  onSaveAndContinue?: (payload: OverdraftSeedPayload) => void;
  ctaText?: string | null;
  /** When false, entered figures are not written to the onboarding seed in local storage. Default true. */
  persistSeed?: boolean;
  /** Starting values (examples, not anyone's saved figures). */
  initialBalance?: number;
  initialRate?: number;
  /** Inside a tool page that already shows the title and description: hide this calculator's own title and intro. */
  embedded?: boolean;
}

/**
 * Signed-out tool: a year's interest on an arranged overdraft. Every figure comes from the
 * engine's `overdraftTool`, which also holds the limits, examples and floors; this component
 * formats the results.
 */
export const OverdraftCostCalculator: FC<OverdraftCostCalculatorProps> = ({
  onSaveAndContinue,
  ctaText = OVERDRAFT_DEFAULT_CTA,
  persistSeed = true,
  initialBalance = OVERDRAFT_EXAMPLE.balance,
  initialRate = OVERDRAFT_EXAMPLE.rate,
  embedded = false,
}) => {
  // Held at 0 so a negative entry never reaches the engine (a negative rate would give a negative cost).
  const [balance, setBalance] = useState(floorAtZero(initialBalance));
  const [rate, setRate] = useState(floorAtZero(initialRate));

  const tool = useMemo(() => overdraftTool({ balance, rate }), [balance, rate]);

  const announcement = overdraftAnnouncement(money(tool.annualCost));

  const handleSave = () => {
    const payload: OverdraftSeedPayload = {
      mode: "DEBT",
      totalUnsecuredDebt: balance,
      inferredModules: ["accounts", "debt", "budget"],
      timestamp: Date.now(),
    };
    if (persistSeed) {
      persistOnboardingSeed(payload);
    }
    if (onSaveAndContinue) {
      onSaveAndContinue(payload);
    } else if (typeof window !== "undefined") {
      window.location.href = "/signup";
    }
  };

  const controls = (
    <div className={overdraftControls()}>
      <SliderField
        format="currency"
        label={OVERDRAFT_COPY.balance}
        max={OVERDRAFT_LIMITS.balance.max}
        min={OVERDRAFT_LIMITS.balance.min}
        step={OVERDRAFT_LIMITS.balance.step}
        value={balance}
        onChange={(v) => setBalance(floorAtZero(v))}
      />
      <SliderField
        format="percent"
        fractionDigits={1}
        helperText={OVERDRAFT_COPY.rateHelp}
        label={OVERDRAFT_COPY.rate}
        max={OVERDRAFT_LIMITS.rate.max}
        min={OVERDRAFT_LIMITS.rate.min}
        step={OVERDRAFT_LIMITS.rate.step}
        value={rate}
        onChange={(v) => setRate(floorAtZero(v))}
      />
    </div>
  );

  const content = (
    <div className={overdraftContent()}>
      {/* Illustration outcome, not a saved figure, so a plain outcome card rather than a KpiStrip.
          The monthly figure is the one supporting figure, in the card's own caption (it replaced a
          second card, so this caption may carry one figure). */}
      <div className={overdraftOutcomes()} data-density="compact" data-testid="overdraft-outcomes">
        <KpiCard
          label={OVERDRAFT_COPY.kpiYear}
          subtext={
            <>
              <Money value={tool.monthlyCost} /> {OVERDRAFT_COPY.monthLine}
            </>
          }
          value={tool.annualCost}
        />
      </div>

      {ctaText === null ? null : (
        <Button className={overdraftCta()} size="md" variant="primary" onClick={handleSave}>
          {ctaLabel(ctaText)} <Icon icon={ArrowRight} size="sm" />
        </Button>
      )}

      {/* Closed by default so the first view keeps to the outcome (P1). */}
      <CollapsibleDrawer title={OVERDRAFT_COPY.explainerTitle} variant="quiet">
        <p className={overdraftExplainer()}>{OVERDRAFT_COPY.explainer}</p>
      </CollapsibleDrawer>

      <ProjectionNotice />
      <LiveRegion debounceMs={1000} message={announcement} visuallyHidden />
    </div>
  );

  return (
    <div className={overdraftRoot()} data-testid="overdraft-cost-tool">
      {embedded ? null : (
        <div className={overdraftHeader()}>
          <h2 className={overdraftTitle()}>{OVERDRAFT_COPY.title}</h2>
          <p className={overdraftIntro()}>{OVERDRAFT_COPY.intro}</p>
        </div>
      )}

      <SimulatorSplitLayout
        content={content}
        contentLabel={OVERDRAFT_COPY.contentLabel}
        controls={controls}
        controlsLabel={OVERDRAFT_COPY.controlsLabel}
      />
    </div>
  );
};

export default OverdraftCostCalculator;
