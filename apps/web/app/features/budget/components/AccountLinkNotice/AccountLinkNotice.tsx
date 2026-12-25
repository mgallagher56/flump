import { ACCOUNT_LINK, accountLinkNote } from "@flump/copy/budget";
import type { BudgetAccountLinkOffer } from "@flump/finance-engine";
import { Button } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { accountLinkNotice } from "./AccountLinkNotice.styles";

export interface AccountLinkNoticeProps {
  /** A budget entry that matches one account's monthly saving or payment (the engine's offer). */
  offer: Pick<BudgetAccountLinkOffer, "rowId" | "rowName" | "accountName" | "monthly" | "link">;
  /** Links the entry to the account. Rejects when the save failed; the page says why. */
  onLink: () => Promise<void>;
  /** Keeps the entry as typed. Nothing is saved: the note goes for this visit only. */
  onKeep: () => void;
}

/**
 * One quiet note on a budget entry that matches an account's saved monthly saving or payment
 * (system audit slice 5, decision 1): the entry is a typed copy that goes stale when the account
 * changes. It offers a one-tap link and changes nothing on its own: a typed figure is the person's.
 */
export const AccountLinkNotice: FC<AccountLinkNoticeProps> = ({ offer, onLink, onKeep }) => {
  const slots = accountLinkNotice();
  const { formatCurrency } = useFormatCurrency();
  const [linking, setLinking] = useState(false);
  // Keyed by the row's id: two rows may share a name, and a name may hold no Latin letters.
  const key = offer.rowId;
  const [before, after] = accountLinkNote(offer);

  const link = async () => {
    setLinking(true);
    try {
      await onLink();
    } catch {
      // The page shows what went wrong; the note stays so it can be tried again.
    } finally {
      setLinking(false);
    }
  };

  return (
    <div aria-label={ACCOUNT_LINK.about(offer.rowName)} className={slots.root} role="note">
      <div className={slots.copy}>
        <p className={slots.entry}>{offer.rowName}</p>
        <p className={slots.text}>
          {before}
          <span className={slots.amount}>
            {formatCurrency(offer.monthly, { maximumFractionDigits: 0 })}
          </span>
          {after}
        </p>
      </div>
      <div className={slots.actions}>
        <Button
          data-testid={`account-link-${key}-link-btn`}
          id={`account-link-${key}-link-btn`}
          pending={linking}
          size="sm"
          variant="outline"
          onClick={() => void link()}
        >
          {ACCOUNT_LINK.link(offer.accountName)}
        </Button>
        <Button
          className={slots.keepButton}
          data-testid={`account-link-${key}-keep-btn`}
          disabled={linking}
          flush="both"
          id={`account-link-${key}-keep-btn`}
          size="sm"
          variant="ghost"
          onClick={onKeep}
        >
          {ACCOUNT_LINK.keep}
        </Button>
      </div>
    </div>
  );
};
