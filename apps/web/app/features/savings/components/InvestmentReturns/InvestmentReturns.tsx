import { selectRecordedReturns } from "@flump/finance-engine";
import type { RecordedReturnAccount, RecordedReturnDetail } from "@flump/finance-engine";
import { TrendingUp } from "@flump/icons/web";
import { CollapsibleSection } from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import RecordedReturn, {
  RECORDED_RETURN_HEADING,
} from "~/components/accounts/RecordedReturn/RecordedReturn";
import { londonMonth } from "~/utils/londonMonth";
import { returnsGrid } from "./InvestmentReturns.styles";

export type InvestmentReturnsAccount = RecordedReturnAccount;
export type InvestmentReturnsDetail = RecordedReturnDetail;

export interface InvestmentReturnsProps {
  accounts: ReadonlyArray<InvestmentReturnsAccount>;
  /** Every account's monthly balance rows, as the savings loader returns them. */
  accountDetails: ReadonlyArray<InvestmentReturnsDetail>;
}

/**
 * The savings page's estimated returns (owner item 10b): for each investment account (Stocks and
 * Shares ISAs and general investment accounts, which have no fixed rate), the return worked out
 * from its recorded monthly balances, per year and overall. Renders nothing without an investment
 * account. Supplementary (collapsible sections spec, 9 Dec 2026): closed to how many accounts it
 * covers, remembered per device.
 */
export const investmentReturnsSummary = (count: number): string =>
  `${count} investment ${count === 1 ? "account" : "accounts"}`;

export const InvestmentReturns: FC<InvestmentReturnsProps> = ({ accounts, accountDetails }) => {
  // Which accounts and their recorded months are the engine's (E12 S12); months after the
  // current London month are left out.
  const investments = useMemo(
    () => selectRecordedReturns(accounts, accountDetails, londonMonth()),
    [accounts, accountDetails],
  );

  if (investments.length === 0) {
    return null;
  }

  return (
    <CollapsibleSection
      domain="savings"
      headingId="investment-returns-heading"
      icon={TrendingUp}
      id="investment-returns"
      persistKey="savings.investment-returns"
      summary={investmentReturnsSummary(investments.length)}
      title={RECORDED_RETURN_HEADING}
    >
      <div className={returnsGrid()}>
        {investments.map((inv) => (
          <RecordedReturn
            assumedAnnualReturn={inv.assumed}
            balances={inv.balances}
            heading={inv.name}
            headingLevel="h3"
            id={`investment-return-${inv.id}`}
            key={inv.id}
            monthlyContribution={inv.monthly}
          />
        ))}
      </div>
    </CollapsibleSection>
  );
};

export default InvestmentReturns;
