import { addSavedFigure, SAVED_FIGURES, savedFigureNote } from "@flump/copy/budget";
import type { BudgetLinkOffer } from "@flump/finance-engine";
import { Button, Card } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { budgetLinkNotice } from "./BudgetLinkNotice.styles";

export interface BudgetLinkNoticeProps {
  /** Saved figures not in the budget yet (the engine's `budgetLinkOffers`). Nothing shows when empty. */
  offers: ReadonlyArray<BudgetLinkOffer>;
  /** Adds the saved figure as its own linked entry. Rejects when the save failed; the page says why. */
  onAdd: (offer: BudgetLinkOffer) => Promise<void>;
  /**
   * Turns on choosing: the person's entries then offer to be replaced by the saved figure (opening
   * the editor first from the page). Left out once choosing, when those buttons are on the entries.
   */
  onChooseEntry?: () => void;
}

/**
 * One quiet note on the budget page when a saved figure (take-home pay, the rent or mortgage
 * payment) is not in the budget: the budget has entries of that kind of its own, so the saved
 * figure is neither added nor swapped in unasked, and it is counted nowhere until the person
 * chooses. It says so plainly and offers both choices: add the saved figure as its own entry, or
 * replace one of their entries with it.
 */
export const BudgetLinkNotice: FC<BudgetLinkNoticeProps> = ({ offers, onAdd, onChooseEntry }) => {
  const slots = budgetLinkNotice();
  const { formatCurrency } = useFormatCurrency();
  const [adding, setAdding] = useState<BudgetLinkOffer["link"] | null>(null);
  if (offers.length === 0) {
    return null;
  }

  // Nothing can take the saved figure's place when every entry of the kind has ended, or holds
  // later amounts of its own.
  const replaceable = offers.some((offer) => offer.rowIds.length > 0);

  const add = async (offer: BudgetLinkOffer) => {
    if (adding) {
      return;
    }
    setAdding(offer.link);
    try {
      await onAdd(offer);
    } catch {
      // The page shows what went wrong; the note stays so it can be tried again.
    } finally {
      setAdding(null);
    }
  };

  return (
    <Card
      grain="standard"
      material="glass"
      aria-label={SAVED_FIGURES.label}
      className={slots.root}
      data-testid="budget-link-notice"
      id="budget-link-notice"
      padding="md"
      role="note"
    >
      {offers.map((offer) => {
        const [before, after] = savedFigureNote(offer);
        const figure = formatCurrency(offer.monthly, { maximumFractionDigits: 0 });
        return (
          <div
            className={slots.item}
            data-testid={`budget-link-notice-${offer.link}`}
            id={`budget-link-notice-${offer.link}`}
            key={offer.link}
          >
            <p className={slots.text}>
              {before}
              <span className={slots.amount}>{figure}</span>
              {after}
            </p>
            <div className={slots.actions}>
              <Button
                data-testid={`budget-link-notice-add-${offer.link}`}
                id={`budget-link-notice-add-${offer.link}`}
                disabled={adding !== null && adding !== offer.link}
                pending={adding === offer.link}
                size="sm"
                variant="outline"
                onClick={() => void add(offer)}
              >
                {addSavedFigure(offer, figure)}
              </Button>
            </div>
          </div>
        );
      })}
      {!replaceable ? null : onChooseEntry ? (
        <div className={slots.actions}>
          {/* A link, not a ghost button: a ghost draws no edge, so its label sat 16px in from the
              outlined Add buttons above and the column looked out of line. */}
          <Button
            data-testid="budget-link-notice-choose"
            id="budget-link-notice-choose"
            size="sm"
            variant="link"
            onClick={onChooseEntry}
          >
            {SAVED_FIGURES.replace}
          </Button>
        </div>
      ) : (
        <p className={slots.text}>{SAVED_FIGURES.replaceOnEntry}</p>
      )}
    </Card>
  );
};
