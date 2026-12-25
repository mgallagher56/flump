import { HIDE_AMOUNTS } from "@flump/copy/settings";
import type { FigureWorking as FigureWorkingModel } from "@flump/finance-engine/accounts";
import { Children, isValidElement, useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Card } from "../Card/Card";
import { SAID_BY_CHART } from "../ChartFigure/ChartFigure";
import { FigureWorking } from "../FigureWorking/FigureWorking";
import type { IconTileTone } from "../IconTile/IconTile.styles";
import { formatWholePounds, Money } from "../Money/Money";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Text } from "../Text/Text";
import { createStyles } from "./AccountGroup.styles";

/** A group's total: its words and the engine's figure. */
interface AccountGroupTotal {
  label: string;
  value: number;
  /** The engine's working for the total (W5): its button follows the total's words. */
  working?: FigureWorkingModel | null;
}

export interface AccountGroupProps {
  /** "What you own", read as a heading. */
  title: string;
  /** One line saying what the group is. */
  description: string;
  /** The header's stamp tile (the accounts area's neutral tile, W1 spec 3.1). */
  tile?: { name: IconName; tone: IconTileTone };
  /** The rows (`AccountRow`). */
  children: ReactNode;
  /** Shown only for a group of two or more rows: a total that repeats its one row is noise. */
  total?: AccountGroupTotal | null;
  /** One quiet line under the group (the student loan facts). */
  footnote?: string | null;
  testID?: string;
}

/**
 * One group of the accounts list, as web's `Group`: the section header (tile, heading and its line
 * on the rule), the rows in a glass card with the standard grain (ruling 2) and the total under
 * them, then a footnote. The total is one element ("Total you own, £427,000", or "Total you own,
 * Hidden" where amounts are hidden, E12 S18). As web's DataList,
 * the rows touch, with a fine line between them, so every point of the list opens a row (M1 step 5
 * round 2: the card's 8 point gap left dead strips between rows).
 */
export function AccountGroup({
  title,
  description,
  tile,
  children,
  total,
  footnote,
  testID,
}: AccountGroupProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // Hidden (E12 S18): the total's working, which opens the figures, is not offered.
  const hidden = useAmountsHidden();
  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader
        title={title}
        description={description}
        tile={tile}
        testID={testID ? `${testID}-header` : undefined}
      />
      <Card variant="glass" padding="none" testID={testID ? `${testID}-card` : undefined}>
        <View style={styles.rows} testID={testID ? `${testID}-rows` : undefined}>
          {Children.toArray(children).map((row, index) => (
            // Every row in the same wrapper, keyed by the row's own key (Children.toArray keys each
            // one): a row that becomes first (Hide amounts regrouping, E12 S18) is not remounted.
            <View
              key={isValidElement(row) ? row.key : index}
              style={index === 0 ? null : styles.divided}
            >
              {row}
            </View>
          ))}
          {total ? (
            total.working ? (
              // One tree hidden or shown (E12 S18): the line stays mounted, so focus stays on it.
              <View style={styles.totalWithWorking}>
                <FigureWorking
                  working={total.working}
                  offered={!hidden}
                  // The figure is read with its label, before the button between them.
                  end={
                    <View {...SAID_BY_CHART}>
                      <Money value={total.value} size="md" />
                    </View>
                  }
                  testID={testID ? `${testID}-total-working` : undefined}
                >
                  <View
                    accessible
                    accessibilityLabel={spokenTotal(total, hidden)}
                    testID={testID ? `${testID}-total` : undefined}
                  >
                    <Text textStyle="label.md" wholeWords>
                      {total.label}
                    </Text>
                  </View>
                </FigureWorking>
              </View>
            ) : (
              <TotalLine total={total} styles={styles} testID={testID} />
            )
          ) : null}
        </View>
      </Card>
      {footnote ? (
        <Text textStyle="body.sm" color="secondary">
          {footnote}
        </Text>
      ) : null}
    </View>
  );
}

/** What a screen reader hears for the total: "Total you own, £427,000". */
const spokenTotal = ({ label, value }: AccountGroupTotal, hidden: boolean): string =>
  `${label}, ${hidden ? HIDE_AMOUNTS.spoken : formatWholePounds(value).replace(/^-/, "minus ")}`;

/** The total with no working, one element ("Total you own, £427,000"). */
function TotalLine({
  total,
  styles,
  testID,
}: {
  total: AccountGroupTotal;
  styles: ReturnType<typeof createStyles>;
  testID?: string;
}) {
  const hidden = useAmountsHidden();
  const stacked = useLargeText();
  return (
    <View
      accessible
      accessibilityLabel={spokenTotal(total, hidden)}
      style={[stacked ? styles.totalStacked : styles.totalLine, styles.total]}
      testID={testID ? `${testID}-total` : undefined}
    >
      <Text textStyle="label.md" wholeWords style={stacked ? null : styles.totalLabel}>
        {total.label}
      </Text>
      <Money value={total.value} size="md" />
    </View>
  );
}
