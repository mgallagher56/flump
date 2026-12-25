import { useMemo } from "react";
import type { ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { buttonMaxWidth } from "../Button/Button.styles";
import type { IconProps } from "../Icon/Icon";
import { Text } from "../Text/Text";
import { createStyles } from "./EmptyState.styles";

/** One way on from an empty state. */
interface EmptyStateAction {
  label: string;
  /** The spoken name when it differs from the words (a website button says what it was for). */
  accessibilityLabel?: string;
  onPress: () => void;
  /** `primary` for the one main action (the default); `link` for one that opens the website. */
  variant?: "primary" | "secondary" | "link";
  icon?: IconProps["name"];
  testID?: string;
}

export interface EmptyStateProps {
  /** What is not here yet ("No accounts yet"), read as a heading. */
  title: string;
  /** One sentence saying what fills it. */
  description: string;
  actions?: ReadonlyArray<EmptyStateAction>;
  /**
   * Decorative artwork above the heading, as web's `illustration` slot: the page's own document
   * picture (`DocumentPicture`, A11). Always hidden from screen readers.
   */
  illustration?: ReactNode;
  testID?: string;
}

/**
 * Nothing saved yet, said plainly, as web's `EmptyState`: a heading, one sentence and the way on.
 * Only for an answer that came back empty; a failed read is `ErrorState`, never this. A page's own
 * picture can sit above the heading, spaced out from it (A11).
 */
export function EmptyState({
  title,
  description,
  actions = [],
  illustration,
  testID,
}: EmptyStateProps) {
  const theme = useTheme();
  const buttonMax = buttonMaxWidth(useWindowDimensions().width, useTextScale());
  const styles = useMemo(() => createStyles(theme, buttonMax), [theme, buttonMax]);
  return (
    <View style={[styles.base, illustration ? styles.pictured : null]} testID={testID}>
      {illustration ? (
        <View
          style={styles.illustration}
          testID={testID && `${testID}-illustration`}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {illustration}
        </View>
      ) : null}
      <Text accessibilityRole="header" textStyle="heading.md">
        {title}
      </Text>
      <Text color="secondary">{description}</Text>
      {actions.map((action) => (
        <Button
          key={action.label}
          label={action.label}
          accessibilityLabel={action.accessibilityLabel}
          variant={action.variant ?? "primary"}
          accessibilityRole={action.variant === "link" ? "link" : "button"}
          icon={action.icon}
          testID={action.testID}
          onPress={action.onPress}
        />
      ))}
    </View>
  );
}
