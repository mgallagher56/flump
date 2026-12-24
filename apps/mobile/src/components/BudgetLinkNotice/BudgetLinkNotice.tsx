import { addSavedFigure, SAVED_FIGURES, savedFigureNote } from "@flump/copy/budget";
import type { BudgetLinkOffer } from "@flump/finance-engine/budget";
import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { formatWholePounds } from "../Money/Money";
import { Text } from "../Text/Text";
import { createStyles } from "./BudgetLinkNotice.styles";

export interface BudgetLinkNoticeProps {
  /** Saved figures not in the budget yet (the engine's `linkOffers`). Nothing shows when empty. */
  offers: ReadonlyArray<BudgetLinkOffer>;
  /** Adds the saved figure as its own linked entry. Resolves once it is saved, or was not. */
  onAdd: (offer: BudgetLinkOffer) => Promise<void>;
  /**
   * Starts choosing which entry the saved figure replaces, in the editor. Left out once choosing,
   * when the buttons are on the entries.
   */
  onChooseEntry?: () => void;
  /** Defaults to "budget-link-notice". */
  testID?: string;
}

/**
 * Web's `BudgetLinkNotice`: take-home pay, or the rent or mortgage payment, is saved but not in the
 * budget, because the budget holds entries of that kind already. It is counted nowhere until the
 * person adds it or puts it in place of an entry of theirs.
 */
export function BudgetLinkNotice({
  offers,
  onAdd,
  onChooseEntry,
  testID = "budget-link-notice",
}: BudgetLinkNoticeProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [adding, setAdding] = useState<BudgetLinkOffer["link"] | null>(null);
  const inFlight = useRef(false);
  if (offers.length === 0) {
    return null;
  }
  const add = async (offer: BudgetLinkOffer) => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setAdding(offer.link);
    try {
      await onAdd(offer);
    } finally {
      inFlight.current = false;
      setAdding(null);
    }
  };
  // Nothing can be replaced when every entry of the kind has ended or holds later amounts.
  const replaceable = offers.some((offer) => offer.rowIds.length > 0);
  return (
    <Card variant="glass" testID={testID}>
      {offers.map((offer) => {
        const figure = formatWholePounds(offer.monthly);
        return (
          <View key={offer.link} style={styles.offer} testID={`${testID}-${offer.link}`}>
            <Text tabular>{savedFigureNote(offer, "Income").join(figure)}</Text>
            <Button
              label={addSavedFigure(offer, figure)}
              variant="outline"
              size="sm"
              pending={adding === offer.link}
              disabled={adding !== null && adding !== offer.link}
              testID={`${testID}-add-${offer.link}`}
              onPress={() => void add(offer)}
            />
          </View>
        );
      })}
      {!replaceable ? null : onChooseEntry ? (
        <Button
          label={SAVED_FIGURES.replace}
          variant="link"
          size="sm"
          style={styles.start}
          testID={`${testID}-choose`}
          onPress={onChooseEntry}
        />
      ) : (
        <Text textStyle="body.sm" color="secondary">
          {SAVED_FIGURES.replaceOnEntry}
        </Text>
      )}
    </Card>
  );
}
