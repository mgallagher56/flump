import { selectRecordedReturns } from "@flump/finance-engine";
import type { RecordedReturnAccount, RecordedReturnDetail } from "@flump/finance-engine";
import { useMemo } from "react";
import type { FC } from "react";
import RecordedReturn, {
  RECORDED_RETURN_HEADING,
} from "~/components/accounts/RecordedReturn/RecordedReturn";
import { londonMonth } from "~/utils/londonMonth";
import { returnsGrid, returnsHeading, returnsRoot } from "./InvestmentReturns.styles";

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
 * account.
 */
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
    <section
      aria-labelledby="investment-returns-heading"
      className={returnsRoot()}
      data-testid="investment-returns"
      id="investment-returns"
    >
      <h2 className={returnsHeading()} id="investment-returns-heading">
        {RECORDED_RETURN_HEADING}
      </h2>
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
    </section>
  );
};

export default InvestmentReturns;
