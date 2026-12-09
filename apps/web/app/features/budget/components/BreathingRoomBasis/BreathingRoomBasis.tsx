import { selectBreathingRoomBasis } from "@flump/finance-engine";
import type { BreathingRoomFixedReason, RawAccount, RawAccountDetail } from "@flump/finance-engine";
import { Landmark, ListChecks } from "@flump/icons/web";
import { Button, CollapsibleDrawer, IconTile, Money, StatusBadge } from "@repo/ui";
import { useMemo } from "react";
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
   * Opens Edit budget, the one place the Essential switch lives (collapsible sections spec,
   * choice D). This list only shows what counts.
   */
  onEditEssentials: () => void;
}

/** Why a row is always counted, in words. */
const FIXED_REASON: Record<BreathingRoomFixedReason, string> = {
  housing: "From your housing details, always counted",
  debt: "Debt payments are always counted",
};

/**
 * "What Breathing room counts" (owner item 32b), beside the saved figure: the accounts it draws on
 * and the spending it covers, in two cards with their own headings and tiles. Which spending is
 * essential is shown, not changed, here: the Essential switch lives in Edit budget only
 * (collapsible sections spec, choice D), and the button opens it. Accounts are listed as facts with
 * a link to Savings, where they are kept up to date. Collapsed by default, so the figure stays the
 * first thing read.
 */
export const BreathingRoomBasis: FC<BreathingRoomBasisProps> = ({
  entries,
  accounts,
  accountDetails,
  onEditEssentials,
}) => {
  const slots = breathingRoomBasis();
  // The engine's rules: current, savings and investment accounts to draw on, spending above £0 a month.
  const { drawOn, spending, counted } = useMemo(
    () => selectBreathingRoomBasis(entries, accounts, accountDetails),
    [entries, accounts, accountDetails],
  );

  return (
    <CollapsibleDrawer
      className={slots.root}
      closedLabel="Show what counts"
      openLabel="Hide what counts"
      subtitle={`${drawOn.length} ${drawOn.length === 1 ? "account" : "accounts"}, ${counted} of ${spending.length} spending entries`}
      title="What Breathing room counts"
    >
      <p className={slots.intro} data-testid="breathing-basis-intro" id="breathing-basis-intro">
        Breathing room is the money in these accounts over the spending marked essential in your
        budget.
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
                const isCounted = reason !== null || entry.isEssential;
                // A line linked from an account is kept with that account, not in Edit budget.
                const linkedNote =
                  reason === null && entry.linked === "savings"
                    ? ". Linked from your savings account"
                    : null;
                const rowId = `breathing-basis-entry-${entry.id.replaceAll(/[^a-z0-9-]/gi, "-")}`;
                return (
                  <li className={slots.item} data-testid={rowId} id={rowId} key={entry.id}>
                    <span className={slots.entryText}>
                      <span>{entry.name}</span>
                      <span className={slots.hint}>
                        {getCategoryLabel(entry.category)},{" "}
                        <Money size="sm" tone="muted" value={monthly} /> a month
                        {reason ? `. ${reason}` : linkedNote}
                      </span>
                    </span>
                    <StatusBadge variant="neutral">
                      {isCounted ? "Essential, counted" : "Not counted"}
                    </StatusBadge>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={slots.empty}>No spending entries yet.</p>
          )}
          {/* Changes the person's own entries; linked lines say where they are kept. */}
          <Button
            className={slots.editButton}
            data-testid="breathing-basis-edit-essentials"
            id="breathing-basis-edit-essentials"
            size="sm"
            variant="outline"
            onClick={onEditEssentials}
          >
            Change what is essential in Edit budget
          </Button>
        </section>
      </div>
    </CollapsibleDrawer>
  );
};

export default BreathingRoomBasis;
