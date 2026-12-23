import { CLOSE_ACCOUNT } from "@flump/copy/accountForms";
import { History } from "@flump/icons/web";
import { CollapsibleSection } from "@repo/ui";
import type { FC } from "react";
import { AccountRows } from "../AccountRows/AccountRows";

export interface ClosedAccount {
  id: string;
  name: string;
  type: string;
  /** The day it was closed, "YYYY-MM-DD". */
  closedOn: string;
}

export interface ClosedAccountsProps {
  accounts: ReadonlyArray<ClosedAccount>;
}

/**
 * The accounts the person closed, under the open ones: shut to how many there are, each with the
 * day it closed and no figure, since all of them are £0. A row opens the account's page, where its
 * past months are and it can be opened again. Nothing with none closed.
 */
export const ClosedAccounts: FC<ClosedAccountsProps> = ({ accounts }) =>
  accounts.length === 0 ? null : (
    <CollapsibleSection
      description={CLOSE_ACCOUNT.listDescription}
      icon={History}
      id="accounts-closed"
      persistKey="accounts.closed"
      summary={CLOSE_ACCOUNT.listSummary(accounts.length)}
      title={CLOSE_ACCOUNT.listTitle}
      tone="neutral"
    >
      <AccountRows
        label={CLOSE_ACCOUNT.listTitle}
        noun={{ one: "closed account", other: "closed accounts" }}
        rows={accounts.map((account) => ({
          id: account.id,
          name: account.name,
          type: account.type,
          detail: CLOSE_ACCOUNT.rowDetail(account.closedOn),
        }))}
      />
    </CollapsibleSection>
  );
