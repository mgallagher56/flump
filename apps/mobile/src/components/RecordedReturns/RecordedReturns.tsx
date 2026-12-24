import { investmentReturnsSummary, RETURNS } from "@flump/copy/savings";
import type { RecordedReturnRow } from "@flump/finance-engine/savings";
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { RecordedReturn } from "../RecordedReturn/RecordedReturn";

export interface RecordedReturnsProps {
  /** The engine's `selectRecordedReturns` rows, one per saved investment account. */
  rows: ReadonlyArray<RecordedReturnRow>;
  /** Defaults to "recorded-returns". */
  testID?: string;
}

/**
 * The Savings page's "Estimated return from your recorded balances", as web's `InvestmentReturns`
 * and `RecordedReturn` (E12 S12): one card per investment account with the return worked out from
 * its recorded months by the engine (`estimateRecordedReturn`), per year and overall, the
 * contribution it assumes and the standard investment line. A past figure, never a prediction. A
 * fall shows with a minus sign in the ordinary text colour. The person's own assumed return is a
 * separate line outside the card, so the two are not compared by placement. Nothing without an
 * investment account. Supplementary (collapsible sections spec, 9 Dec 2026): closed to how many
 * accounts it covers, remembered on this phone.
 */
export function RecordedReturns({ rows, testID = "recorded-returns" }: RecordedReturnsProps) {
  if (rows.length === 0) {
    return null;
  }
  return (
    <CollapsibleSection
      title={RETURNS.heading}
      summary={investmentReturnsSummary(rows.length)}
      tile={{ name: "chart-line", tone: "sage" }}
      persistKey="savings.investment-returns"
      testID={testID}
    >
      {rows.map((row) => (
        <RecordedReturn key={row.id} heading={row.name} row={row} testID={`${testID}-${row.id}`} />
      ))}
    </CollapsibleSection>
  );
}
