import { CLOSE_ACCOUNT } from "@flump/copy/accountForms";
import { History } from "@flump/icons/web";
import {
  Button,
  CollapsibleSection,
  focusWithoutJump,
  InlineAlert,
  useOptionalToast,
} from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import { useFetcher } from "react-router";
import { useFetcherOutcome } from "~/features/feedback/hooks/useFetcherOutcome";
import { versionField } from "~/services/conflict";
import { AccountRows } from "../AccountRows/AccountRows";

const SECTION_ID = "accounts-closed";

export interface ClosedAccount {
  id: string;
  name: string;
  type: string;
  /** The day it was closed, "YYYY-MM-DD". */
  closedOn: string;
  /** Its version, so a change made elsewhere since is not written over. */
  updatedAt?: string;
}

export interface ClosedAccountsProps {
  accounts: ReadonlyArray<ClosedAccount>;
}

/**
 * The accounts the person closed, under the open ones: shut to how many there are, each with the
 * day it closed and no figure, since all of them are £0. A row opens the account's page, where its
 * past months are, and its one button opens the account again (owner, 25 December 2026). Nothing
 * drawn with none closed: the page keeps this mounted while the last one is opened again, so that
 * is still said.
 */
export const ClosedAccounts: FC<ClosedAccountsProps> = ({ accounts }) => {
  const fetcher = useFetcher();
  const { status, error, pending, begin } = useFetcherOutcome(fetcher);
  const toast = useOptionalToast()?.toast;
  const [pressed, setPressed] = useState<ClosedAccount | null>(null);
  const said = useRef<ClosedAccount | null>(null);

  // The button pressed goes with its row, so focus moves to the section's title, or to the account
  // itself when it was the last one here.
  useEffect(() => {
    if (!pressed || said.current === pressed || status !== "succeeded") {
      return;
    }
    if (accounts.some(({ id }) => id === pressed.id)) {
      return;
    }
    said.current = pressed;
    toast?.({
      title: CLOSE_ACCOUNT.rowReopened(pressed.name),
      description: CLOSE_ACCOUNT.rowReopenedNext,
    });
    const next =
      document.getElementById(`${SECTION_ID}-header-toggle`) ??
      document.querySelector<HTMLElement>(`[data-account-row="${CSS.escape(pressed.id)}"]`);
    if (next) {
      focusWithoutJump(next);
    }
  }, [accounts, pressed, status, toast]);

  if (accounts.length === 0) {
    return null;
  }
  const reopen = (account: ClosedAccount) => {
    // One at a time: the fetcher holds one answer.
    if (pending) {
      return;
    }
    setPressed(account);
    begin();
    void fetcher.submit(
      { intent: "reopen", accountId: account.id, ...versionField(account) },
      { method: "POST", action: `/app/accounts/${encodeURIComponent(account.id)}` },
    );
  };
  return (
    <CollapsibleSection
      description={CLOSE_ACCOUNT.listDescription}
      icon={History}
      id={SECTION_ID}
      persistKey="accounts.closed"
      summary={CLOSE_ACCOUNT.listSummary(accounts.length)}
      title={CLOSE_ACCOUNT.listTitle}
      tone="neutral"
    >
      {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
      <AccountRows
        label={CLOSE_ACCOUNT.listTitle}
        noun={CLOSE_ACCOUNT.listNoun}
        rows={accounts.map((account) => ({
          id: account.id,
          name: account.name,
          type: account.type,
          detail: CLOSE_ACCOUNT.rowDetail(account.closedOn),
          action: (
            <Button
              aria-label={CLOSE_ACCOUNT.rowReopenName(account.name)}
              onClick={() => reopen(account)}
              pending={pending && pressed?.id === account.id}
              size="sm"
              type="button"
              variant="outline"
            >
              {CLOSE_ACCOUNT.rowReopen}
            </Button>
          ),
        }))}
      />
    </CollapsibleSection>
  );
};
