import { HOME_CHARTS } from "@flump/copy/homeCharts";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { useMemo } from "react";
import { Platform, View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { pressedStyle } from "../Button/Button.styles";
import { IconTile } from "../IconTile/IconTile";
import type { IconTileTone } from "../IconTile/IconTile.styles";
import { spokenPounds, Money } from "../Money/Money";
import { Pressable } from "../Pressable/Pressable";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { createStyles } from "./AddCardList.styles";

export interface AddableCard {
  key: string;
  name: string;
  icon: IconName;
  tone: IconTileTone;
  /** The person's own figure: an amount, or words. Null while there is none. */
  figure: number | string | null;
  /** Words that hold no amount stay readable with Hide amounts on. */
  figureIsAmount: boolean;
  /** "Estimate", when the figure is one. */
  badge: string | null;
  hint: string;
  isOnHome: boolean;
}

export interface AddCardListProps {
  /** Left out for the first list, which the sheet's own title names. */
  heading?: string;
  hint: string;
  cards: ReadonlyArray<AddableCard>;
  /** Adds a card, or takes off one that is on Home. */
  onCard: (card: Pick<AddableCard, "key" | "name" | "isOnHome">) => void;
}

/** Cards to have on Home, each with the person's own figure. */
export function AddCardList({ heading, hint, cards, onCard }: AddCardListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const amountsHidden = useAmountsHidden();
  return (
    <View style={styles.base}>
      {heading ? (
        <Text accessibilityRole="header" textStyle="heading.sm">
          {heading}
        </Text>
      ) : null}
      <Text color="secondary">{hint}</Text>
      {cards.map(
        ({ key, name, icon, tone, figure, figureIsAmount, badge, hint: about, isOnHome }) => {
          const masked = amountsHidden && figure !== null && figureIsAmount;
          const spoken =
            figure === null
              ? null
              : masked
                ? HIDE_AMOUNTS.spoken
                : typeof figure === "number"
                  ? spokenPounds(figure)
                  : figure;
          return (
            <Pressable
              key={key}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isOnHome }}
              accessibilityLabel={[name, spoken, badge, about].filter(Boolean).join(". ")}
              android_ripple={{ color: theme.colors["surface.subtle"] }}
              style={({ pressed }) => [
                styles.card,
                isOnHome ? styles.onHome : null,
                pressedStyle(pressed, Platform.OS),
              ]}
              testID={`add-card-${key.replace(":", "-")}`}
              onPress={() => onCard({ key, name, isOnHome })}
            >
              <IconTile name={icon} tone={tone} growWithText={false} />
              <View style={styles.words}>
                <Text textStyle="label.md">{name}</Text>
                {figure === null ? null : typeof figure === "number" ? (
                  <Money value={figure} size="md" />
                ) : (
                  <Text tabular>{masked ? HIDE_AMOUNTS.mask : figure}</Text>
                )}
                <Text textStyle="body.sm" color="secondary">
                  {about}
                </Text>
                {badge && figure !== null ? <StatusBadge label={badge} /> : null}
                {isOnHome ? <StatusBadge label={HOME_CHARTS.onHome} icon="circle-check" /> : null}
              </View>
            </Pressable>
          );
        },
      )}
    </View>
  );
}
