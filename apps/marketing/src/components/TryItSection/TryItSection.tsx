import { Tabs } from "@repo/ui";
import { DebtSnowballCalculator, MortgageVsIsaCalculator } from "@repo/ui/calculators";
import type { FC } from "react";
import { useState } from "react";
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

const isDebtTool = (value: string): value is DebtTool =>
  DEBT_TOOLS.some((item) => item.value === value);

/** The two debt and borrowing calculators, one at a time behind one toggle, debt payoff first. */
const DebtAndBorrowingTools: FC = () => {
  const [shown, setShown] = useState<DebtTool>("debt-payoff");
  return (
    <Tabs
      aria-label={TRY_IT.switcherLabel}
      className={switcher()}
      items={[...DEBT_TOOLS]}
      onValueChange={(value) => {
        if (isDebtTool(value)) {
          setShown(value);
        }
      }}
      panels={{
        "debt-payoff": (
          <section aria-labelledby="try-debt-payoff" className={tool()}>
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
        ),
        "mortgage-isa": (
          <section aria-labelledby="try-mortgage-isa" className={tool()}>
            <p className={toolLead()}>{TRY_IT.mortgageIsa.lead}</p>
            <h3 className={toolTitle()} id="try-mortgage-isa">
              {TRY_IT.mortgageIsa.title}
            </h3>
            <p className={toolLine()}>{TRY_IT.mortgageIsa.line}</p>
            <MortgageVsIsaCalculator persistSeed={false} shortForm />
          </section>
        ),
      }}
      size="md"
      value={shown}
    />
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
