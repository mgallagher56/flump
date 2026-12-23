import { accountFacts } from "@flump/copy/accountFacts";
import type { AccountFactsInput } from "@flump/copy/accountFacts";
import { Card } from "@repo/ui";
import type { FC } from "react";
import { fact, factLabel, factList, factValue } from "./AccountFacts.styles";

export interface AccountFactsProps {
  account: AccountFactsInput;
}

/** An account's saved details under its balance: its type, rate, monthly amount and your share. */
export const AccountFacts: FC<AccountFactsProps> = ({ account }) => (
  <Card grain="standard" padding="md">
    <dl className={factList()} data-testid="account-facts" id="account-facts">
      {accountFacts(account).map(({ id, label, value }) => (
        <div className={fact()} key={id}>
          <dt className={factLabel()}>{label}</dt>
          <dd className={factValue()}>{value}</dd>
        </div>
      ))}
    </dl>
  </Card>
);
