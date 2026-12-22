import { DETAILS, editPot } from "@flump/copy/pension";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { AccountRow } from "../AccountRow/AccountRow";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { Text } from "../Text/Text";
import { createStyles, VISIBLE_ROWS } from "./PotList.styles";

/** One pot as the list shows it: the engine's balance at the person's share and its status. */
export interface PotListRow {
  id: string;
  name: string;
  /** The engine's `PensionPagePot.balance`. */
  balance: number;
  /** Only a saved `isCurrent: false` marks a past pot. */
  isCurrent: boolean;
}

export interface PotListProps {
  pots: ReadonlyArray<PotListRow>;
  /** Opens a pot's edit form (S8's account form, delete inside it). Left out offline. */
  onEdit?: (id: string) => void;
  /** Defaults to "pot-list". */
  testID?: string;
}

/**
 * "Your pots", as web's `PensionAccountsList` (E12 S12): one row a pot with the sky tile, its name
 * and "Current pot" or "Past pot", and its balance only when there are two or more (one pot's
 * balance is the hero). Each row is the one control that opens the pot's edit form; past eight
 * rows the rest sit behind "Show all pots". Offline the rows are read-only. Nothing with no pots:
 * the hero carries the one prompt. Only the Pension screen uses it: Retirement (S21) lists the
 * counted accounts read-only in its plan details instead.
 */
export function PotList({ pots, onEdit, testID = "pot-list" }: PotListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (pots.length === 0) {
    return null;
  }
  const showBalances = pots.length > 1;
  const row = (pot: PotListRow) => (
    <AccountRow
      key={pot.id}
      name={pot.name}
      typeLine={pot.isCurrent ? DETAILS.currentPot : DETAILS.pastPot}
      balance={pot.balance}
      showBalance={showBalances}
      tile={{ name: "coins", tone: "sky" }}
      onPress={onEdit ? () => onEdit(pot.id) : undefined}
      // Read out as "Edit Workplace pension": the row opens the edit form here; web's opens the account's page.
      accessibilityHint={onEdit ? editPot(pot.name) : undefined}
      testID={`${testID}-row-${pot.id}`}
    />
  );
  const rest = pots.slice(VISIBLE_ROWS);
  return (
    <View style={styles.base} testID={testID}>
      {/* Web names the list for assistive tech only; the card's heading says what it is. */}
      <Text accessibilityRole="header" textStyle="label.md" color="secondary">
        {DETAILS.pots}
      </Text>
      {pots.slice(0, VISIBLE_ROWS).map(row)}
      {rest.length > 0 ? (
        <CollapsibleDrawer
          label={DETAILS.showAllPots}
          openLabel={DETAILS.hideRestPots}
          testID={`${testID}-more`}
        >
          {rest.map(row)}
        </CollapsibleDrawer>
      ) : null}
    </View>
  );
}
