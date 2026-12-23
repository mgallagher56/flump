import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { useMemo } from "react";
import { View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import type { IconTileTone } from "../IconTile/IconTile.styles";
import { formatWholePounds, Money } from "../Money/Money";
import { Pressable } from "../Pressable/Pressable";
import { SwipeRow } from "../SwipeRow/SwipeRow";
import type { SwipeRowProps } from "../SwipeRow/SwipeRow";
import { Text } from "../Text/Text";
import { createStyles } from "./AccountRow.styles";

export interface AccountRowProps {
  name: string;
  /** "Mortgage · Joint, 50%", or null when the name already says the type. */
  typeLine: string | null;
  /** The person's share, an amount owed as positive (the engine's). Undefined: not known. */
  balance: number | undefined;
  /** A line under the type, such as "This balance is below zero. Check the amount or the account type." */
  note?: string | null;
  /** A domain tile at the start of the row (the Debt screen's apricot tile, E12 S11). */
  tile?: { name: IconName; tone: IconTileTone };
  /**
   * Opens the account's page, or its edit form where the list says so. Left out (offline, where
   * nothing can be changed), the row is read-only: no link and no chevron.
   */
  onPress?: () => void;
  /**
   * The chevron after the balance on a row that opens something. Web's Accounts list draws none
   * (its rows link by the name), so Accounts turns it off; the Debt list keeps it (C1).
   */
  chevron?: boolean;
  /**
   * Draws the balance (default). Off where the screen already shows it: the Pension list with one
   * pot, whose balance is the hero (web's `PensionAccountsList`, E12 S12).
   */
  showBalance?: boolean;
  /** What a screen reader hears after the row, saying where it goes ("Opens the edit form"). */
  accessibilityHint?: string;
  /**
   * What a swipe to the left shows (the Accounts list), and what a screen reader's Actions menu
   * lists. The list holds which row is open. Only on a row that opens something.
   */
  swipe?: Pick<SwipeRowProps, "actions" | "open" | "onOpenChange">;
  testID?: string;
}

/**
 * One account in the list, as a row of web's accounts list (W1: the 40 point stamp tile, 16 points
 * from the card's edge, 12 between tile and words, secondary words lifted on the grained card): the name, the type line under it and
 * one balance, opening the account's page. One element for a screen reader ("Residential mortgage,
 * Mortgage, £186,000"), at least 48 high. A debt is the amount owed, in the ordinary text colour.
 * From 150% text the balance goes under the name and type at the words' full width, and the tile
 * stays at 40 points, so the name never shares its line with the figure and splits mid-word
 * (M1 step 5, iOS at the largest text size: "Persona / l current", "Joint, 5/0/%").
 */
export function AccountRow({
  name,
  typeLine,
  balance,
  note,
  tile,
  onPress,
  chevron = true,
  showBalance = true,
  accessibilityHint,
  swipe,
  testID,
}: AccountRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const figure = balance === undefined ? null : balance;
  // Hidden (E12 S18): a known balance is read "Hidden", as Money draws its mask.
  const masked = useAmountsHidden() && figure !== null;
  const spokenBalance = masked
    ? HIDE_AMOUNTS.spoken
    : formatWholePounds(figure).replace(/^-/, "minus ");
  // The type line's and the note's "·" is sight only; a screen reader hears commas.
  const spoken = [
    name,
    typeLine?.replaceAll(" · ", ", "),
    showBalance ? spokenBalance : null,
    note?.replaceAll(" · ", ", "),
  ]
    .filter(Boolean)
    .join(", ");
  const balanceFigure = (
    <Money value={figure} size="md" testID={testID ? `${testID}-balance` : undefined} />
  );
  const content = (
    <>
      {tile ? (
        <IconTile
          name={tile.name}
          tone={tile.tone}
          growWithText={!stacked}
          testID={testID && `${testID}-tile`}
        />
      ) : null}
      <View style={styles.text} testID={testID && `${testID}-words`}>
        <Text wholeWords>{name}</Text>
        {typeLine ? (
          <Text textStyle="body.sm" color="onCardSecondary" tabular wholeWords>
            {typeLine}
          </Text>
        ) : null}
        {note ? (
          <Text
            textStyle="body.sm"
            color="onCardSecondary"
            testID={testID ? `${testID}-note` : undefined}
          >
            {note}
          </Text>
        ) : null}
        {stacked && showBalance ? balanceFigure : null}
      </View>
      {stacked || !showBalance ? null : balanceFigure}
    </>
  );
  if (!onPress) {
    return (
      <View
        accessible
        accessibilityLabel={spoken}
        testID={testID}
        style={[styles.row, stacked ? styles.rowStacked : null]}
      >
        {content}
      </View>
    );
  }
  const row = (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={spoken}
      accessibilityHint={accessibilityHint}
      accessibilityActions={swipe?.actions.map(({ id, label }) => ({ name: id, label }))}
      onAccessibilityAction={
        swipe
          ? ({ nativeEvent }) =>
              swipe.actions.find(({ id }) => id === nativeEvent.actionName)?.onPress()
          : undefined
      }
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        stacked ? styles.rowStacked : null,
        pressed ? styles.pressed : null,
      ]}
      onPress={onPress}
    >
      {content}
      {chevron ? (
        <Icon name="chevron-right" size="sm" testID={testID && `${testID}-chevron`} />
      ) : null}
    </Pressable>
  );
  return swipe ? (
    <SwipeRow {...swipe} testID={testID && `${testID}-swipe`}>
      {row}
    </SwipeRow>
  ) : (
    row
  );
}
