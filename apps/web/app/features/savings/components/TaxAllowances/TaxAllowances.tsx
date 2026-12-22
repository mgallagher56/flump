import {
  allowanceNotes,
  allowanceRows,
  allowancesIntro,
  allowanceWorking,
  TAX_ALLOWANCES,
} from "@flump/copy/taxAllowances";
import type { TaxAllowances as TaxAllowancesFigures } from "@flump/finance-engine";
import { Percent } from "@flump/icons/web";
import {
  Card,
  CollapsibleDrawer,
  CollapsibleSection,
  DataList,
  DELTA_PANEL_COPY,
  ProjectionNotice,
} from "@repo/ui";
import type { FC } from "react";
import {
  allowancesBody,
  allowancesLines,
  allowancesText,
  numericField,
} from "./TaxAllowances.styles";

export interface TaxAllowancesProps {
  /** The engine's figures for this tax year (`selectTaxAllowances`, worked out in the loader). */
  allowances: TaxAllowancesFigures;
}

/**
 * "Your tax allowances" on Savings (UK, behind the `allowances` rollout area): how much of the ISA,
 * Personal Savings and dividend allowances the saved figures use this tax year. It states what is
 * used, the same for everyone. It never shows what is left, a bar, a countdown or a warning
 * (`fable-decider`, 22 December 2026; advice policy R1, R2).
 */
export const TaxAllowances: FC<TaxAllowancesProps> = ({ allowances }) => (
  <CollapsibleSection
    defaultOpen
    description={allowancesIntro(allowances)}
    domain="savings"
    icon={Percent}
    id="tax-allowances"
    persistKey="savings.tax-allowances"
    summary={allowancesIntro(allowances)}
    title={TAX_ALLOWANCES.title}
  >
    <Card grain="standard">
      <div className={allowancesBody()}>
        <DataList
          items={allowanceRows(allowances).map((row) => ({
            id: row.id,
            label: row.label,
            secondary: <span className={numericField()}>{row.note}</span>,
            valueDisplay: <span className={numericField()}>{row.figure}</span>,
          }))}
          label={TAX_ALLOWANCES.listLabel}
        />
        <div
          className={allowancesLines()}
          data-testid="tax-allowances-notes"
          id="tax-allowances-notes"
        >
          {allowanceNotes(allowances).map((line) => (
            <p className={allowancesText()} key={line}>
              {line}
            </p>
          ))}
        </div>
        <CollapsibleDrawer title={TAX_ALLOWANCES.working} variant="quiet">
          <div className={allowancesLines()}>
            {allowanceWorking(allowances).map((line) => (
              <p className={allowancesText()} key={line}>
                {line}
              </p>
            ))}
          </div>
        </CollapsibleDrawer>
        <ProjectionNotice lead={DELTA_PANEL_COPY.unverifiedBanner} />
      </div>
    </Card>
  </CollapsibleSection>
);
