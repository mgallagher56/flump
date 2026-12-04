import { selectBreathingRoomBasis } from "@flump/finance-engine";
import type { BreathingRoomFixedReason, RawAccount, RawAccountDetail } from "@flump/finance-engine";
import { Landmark, ListChecks } from "@flump/icons/web";
import { CollapsibleDrawer, IconTile, Money, Switch } from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { SampleAwareLink } from "~/components/navigation/SampleAwareLink";
import { getCategoryLabel } from "~/types/budget";
import type { BudgetEntry } from "~/types/budget";
import { breathingRoomBasis } from "./BreathingRoomBasis.styles";

export interface BreathingRoomBasisProps {
  /** The page's rows, linked ones included (they show as always counted). */
  entries: Array<BudgetEntry>;
  accounts: ReadonlyArray<RawAccount>;
  accountDetails: ReadonlyArray<RawAccountDetail>;
  /**
   * Saves one entry's Essential flag: the one stored value the editor's Essential switch also
   * reads and writes (owner item 32b). Rejects on failure (the page shows the error).
   */
  onSetEssential: (id: string, isEssential: boolean) => Promise<void>;
}

/** Why a row is always counted, in words. */
const FIXED_REASON: Record<BreathingRoomFixedReason, string> = {
  housing: "From your housing details, always counted",
  debt: "Debt payments are always counted",
};

/**
 * "What Breathing room counts" (owner item 32b), beside the saved figure: the accounts it draws on
 * and the spending it covers, in two cards with their own headings and tiles. Each spending switch
 * is the entry's own Essential flag, so it is in step with the editor's switch both ways, and
 * changing it changes the saved figure. Accounts are listed as facts with a link to Savings,
 * where they are kept up to date. Collapsed by default, so the figure stays the first thing read.
 */
export const BreathingRoomBasis: FC<BreathingRoomBasisProps> = ({
  entries,
  accounts,
  accountDetails,
  onSetEssential,
}) => {
  const slots = breathingRoomBasis();
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(() => new Set());
  // The engine's rules: current, savings and investment accounts to draw on, spending above £0 a month.
  const { drawOn, spending, counted } = useMemo(
    () => selectBreathingRoomBasis(entries, accounts, accountDetails),
    [entries, accounts, accountDetails],
  );

  const toggle = async (entry: BudgetEntry, next: boolean) => {
    if (pendingIds.has(entry.id)) {
      return;
    }
    setPendingIds((prev) => new Set(prev).add(entry.id));
    try {
      await onSetEssential(entry.id, next);
    } catch {
      // The page shows what went wrong; the switch keeps the saved value.
    } finally {
      setPendingIds((prev) => {
        const nextSet = new Set(prev);
        nextSet.delete(entry.id);
        return nextSet;
      });
    }
  };

  return (
    <CollapsibleDrawer
      className={slots.root}
      closedLabel="Show what counts"
      openLabel="Hide what counts"
      subtitle={`${drawOn.length} ${drawOn.length === 1 ? "account" : "accounts"}, ${counted} of ${spending.length} spending entries`}
      title="What Breathing room counts"
    >
      <p className={slots.intro} data-testid="breathing-basis-intro" id="breathing-basis-intro">
        Breathing room is the money in these accounts over the spending switched on here. A switch
        sets whether that entry is essential in your budget.
      </p>
      <div className={slots.cards}>
        <section aria-labelledby="breathing-basis-accounts-heading" className={slots.card}>
          <div className={slots.cardHead}>
            <IconTile domain="budget" icon={Landmark} />
            <h3 className={slots.cardTitle} id="breathing-basis-accounts-heading">
              Accounts it draws on
            </h3>
          </div>
          {drawOn.length > 0 ? (
            <ul className={slots.list}>
              {drawOn.map(({ account, balance }) => (
                <li className={slots.item} key={account.id}>
                  <span>{account.name}</span>
                  <Money size="sm" value={balance} />
                </li>
              ))}
            </ul>
          ) : (
            <p className={slots.empty}>No current, savings or investment accounts yet.</p>
          )}
          <p className={slots.note}>Pensions are not counted.</p>
          <SampleAwareLink
            className={slots.link}
            data-testid="breathing-basis-savings-link"
            id="breathing-basis-savings-link"
            sampleAriaLabel="Sign up to view or update your savings accounts"
            sampleLabel="View or update your savings accounts"
            to="/app/savings"
          >
            View or update your savings accounts
          </SampleAwareLink>
        </section>
        <section aria-labelledby="breathing-basis-spending-heading" className={slots.card}>
          <div className={slots.cardHead}>
            <IconTile domain="pay" icon={ListChecks} />
            <h3 className={slots.cardTitle} id="breathing-basis-spending-heading">
              Spending it covers
            </h3>
          </div>
          {spending.length > 0 ? (
            <ul className={slots.list}>
              {spending.map(({ entry, monthly, fixedReason }) => {
                const reason = fixedReason ? FIXED_REASON[fixedReason] : null;
                return (
                  <li className={slots.switchItem} key={entry.id}>
                    <Switch
                      aria-describedby="breathing-basis-intro"
                      checked={reason !== null || entry.isEssential}
                      data-testid={`breathing-basis-essential-${entry.id}`}
                      disabled={reason !== null || pendingIds.has(entry.id)}
                      hint={
                        <span className={slots.hint}>
                          {getCategoryLabel(entry.category)},{" "}
                          <Money size="sm" tone="muted" value={monthly} /> a month
                          {reason ? `. ${reason}` : null}
                        </span>
                      }
                      id={`breathing-basis-essential-${entry.id.replaceAll(/[^a-z0-9-]/gi, "-")}`}
                      label={entry.name}
                      onChange={(event) => void toggle(entry, event.target.checked)}
                    />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={slots.empty}>No spending entries yet.</p>
          )}
        </section>
      </div>
    </CollapsibleDrawer>
  );
};

export default BreathingRoomBasis;
