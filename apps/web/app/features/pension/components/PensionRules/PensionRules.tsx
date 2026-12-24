import { RULES } from "@flump/copy/pension";
import { pensionRulesLines } from "@flump/finance-engine";
import { CollapsibleDrawer } from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { rulesList } from "./PensionRules.styles";

export interface PensionRulesProps {
  /** Paid in each year at the saved figures (you, your employer and payments into pots). `null` when unknown. */
  annualPaidIn: number | null;
  /** Saved facts, read only here. They are changed in "Your pots". */
  methodSet: boolean;
  isSalarySacrifice: boolean;
  passEmployerNi: boolean;
  /** Self-employed: no lines about an employer. */
  paysOwnPension?: boolean;
}

/**
 * "UK pension rules": one quiet drawer of saved facts and UK rules, one figure per item (E16
 * P1.6). Closed by default, so none of these count in the first view. It holds no projection:
 * those are on the Retirement page (decision RD6).
 */
export const PensionRules: FC<PensionRulesProps> = ({
  annualPaidIn,
  methodSet,
  isSalarySacrifice,
  passEmployerNi,
  paysOwnPension = false,
}) => {
  // The lines and the year's figures in them are the engine's (E12 S12), for today's tax year.
  // Today is read once, when the panel first renders.
  const [today] = useState(() => new Date());
  const lines = useMemo(
    () =>
      pensionRulesLines({
        annualPaidIn,
        methodSet,
        isSalarySacrifice,
        passEmployerNi,
        paysOwnPension,
        today,
      }),
    [annualPaidIn, methodSet, isSalarySacrifice, passEmployerNi, paysOwnPension, today],
  );
  return (
    <CollapsibleDrawer title={RULES.title} variant="quiet">
      <ul className={rulesList()} data-testid="pension-rules" id="pension-rules">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </CollapsibleDrawer>
  );
};
