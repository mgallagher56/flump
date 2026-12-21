import { SegmentedControl } from "@repo/ui";
import { DebtSnowballCalculator, MortgageVsIsaCalculator } from "@repo/ui/calculators";
import type { FC } from "react";
import { useState, useSyncExternalStore } from "react";
import { TRY_IT } from "../../utils/featureAreas";
import { MarketingSection } from "../MarketingSection/MarketingSection";
import { PayRiseTeaser } from "../PayRiseTeaser/PayRiseTeaser";
import {
  methodList,
  methodItem,
  switcher,
  tool,
  toolLead,
  toolLine,
  toolTitle,
} from "./TryItSection.styles";

export interface TryItSectionProps {
  /** The two pages with a kept calculator (D9). */
  area: "pay" | "debt-and-borrowing";
}

type DebtTool = "debt-payoff" | "mortgage-isa";

const DEBT_TOOLS: ReadonlyArray<{ value: DebtTool; label: string }> = [
  { value: "debt-payoff", label: TRY_IT.debtPayoff.tab },
  { value: "mortgage-isa", label: TRY_IT.mortgageIsa.tab },
];

const subscribeToHash = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

const readHash = () => window.location.hash;

/** The two debt and borrowing calculators, one at a time behind one toggle, debt payoff first. */
const DebtAndBorrowingTools: FC = () => {
  // A link to the mortgage calculator (the features index's "overpay or save" line) opens it
  // until the visitor chooses. The server render, with no hash, shows debt payoff.
  const hash = useSyncExternalStore(subscribeToHash, readHash, () => "");
  const [chosen, setShown] = useState<DebtTool | null>(null);
  const shown: DebtTool = chosen ?? (hash === "#try-mortgage-isa" ? "mortgage-isa" : "debt-payoff");
  return (
    <div className={switcher()}>
      <SegmentedControl
        data-testid="try-it-switch"
        id="try-it-switch"
        hideLegend
        legend={TRY_IT.switcherLabel}
        onValueChange={setShown}
        options={DEBT_TOOLS}
        value={shown}
      />
      {/* Both stay in the page, one hidden, so a link to either calculator has its anchor. */}
      <section
        aria-labelledby="try-debt-payoff"
        className={tool()}
        hidden={shown !== "debt-payoff"}
      >
        <h3 className={toolTitle()} id="try-debt-payoff">
          {TRY_IT.debtPayoff.title}
        </h3>
        <ul className={methodList()}>
          {TRY_IT.debtPayoff.methods.map((method) => (
            <li className={methodItem()} key={method}>
              {method}
            </li>
          ))}
        </ul>
        <DebtSnowballCalculator persistSeed={false} shortForm />
      </section>
      <section
        aria-labelledby="try-mortgage-isa"
        className={tool()}
        hidden={shown !== "mortgage-isa"}
      >
        <p className={toolLead()}>{TRY_IT.mortgageIsa.lead}</p>
        <h3 className={toolTitle()} id="try-mortgage-isa">
          {TRY_IT.mortgageIsa.title}
        </h3>
        <p className={toolLine()}>{TRY_IT.mortgageIsa.line}</p>
        <MortgageVsIsaCalculator persistSeed={false} shortForm />
      </section>
    </div>
  );
};

/**
 * "Try it with your own numbers" (E42 S6b, plan section 4.4): the kept calculators in their short
 * forms, with example starting values. Nothing is saved and nothing ends in a sign-up button. On
 * Debt and borrowing one toggle shows one calculator at a time, debt payoff first (owner, 20
 * December 2026). The two debt ways and the two mortgage options are shown with the same weight.
 */
export const TryItSection: FC<TryItSectionProps> = ({ area }) => (
  <MarketingSection id="try-it" subtitle={TRY_IT.subtitle} title={TRY_IT.title}>
    {area === "pay" ? (
      <div className={tool()}>
        <PayRiseTeaser embedded link="none" />
      </div>
    ) : (
      <DebtAndBorrowingTools />
    )}
  </MarketingSection>
);
