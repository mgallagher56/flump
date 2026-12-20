import type { ImportStatus } from "@flump/finance-engine/imports";
import { useEffect } from "react";
import { useMemo } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { StatusBadge } from "../../components/StatusBadge/StatusBadge";
import { Text } from "../../components/Text/Text";
import { STATUS_LABEL, STATUS_TONE } from "../../copy/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./ReviewParts.styles";

/** The page's title and the import's status, as web's `PageHeader` with its badge. */
export function ReviewHeading({ title, status }: { title: string; status: ImportStatus }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" textStyle="heading.lg" style={styles.title}>
        {title}
      </Text>
      <StatusBadge label={STATUS_LABEL[status]} tone={STATUS_TONE[status]} testID="import-status" />
    </View>
  );
}

/**
 * Said aloud when a save or an undo has just finished, as web moves focus to the outcome line.
 * Android reads the line's live region; iOS reads this announcement. Never on opening an import
 * that was already saved.
 */
export function useAnnounceAfterAction(sentence: string, acted: boolean) {
  useEffect(() => {
    if (acted && Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibility(sentence);
    }
  }, [acted, sentence]);
}
