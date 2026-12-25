import { CALCULATORS } from "@flump/copy/calculators";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { Icon } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./SignedOutAccountPrompt.styles";

export interface SignedOutAccountPromptProps {
  /** Returns to the sign-in screen, where a person can sign in or create an account. */
  onGoToSignIn: () => void;
  /** `card` under a tool; `row`, a quieter single line, ends the list. Defaults to `card`. */
  layout?: "card" | "row";
}

/**
 * Footnote on the signed-out calculators screens (E12 S17): tells a visitor they can sign in or
 * create an account to save their own figures, and offers one quiet action back to sign-in.
 */
export function SignedOutAccountPrompt({
  onGoToSignIn,
  layout = "card",
}: SignedOutAccountPromptProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (layout === "row") {
    return (
      <View style={styles.rule}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${CALCULATORS.saveYourFigures}. ${CALCULATORS.signInOrCreate}`}
          testID="signed-out-go-to-sign-in"
          style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
          onPress={onGoToSignIn}
        >
          <View style={styles.words}>
            <Text style={styles.name}>{CALCULATORS.saveYourFigures}</Text>
            <Text textStyle="body.sm" color="secondary">
              {CALCULATORS.signInOrCreate}
            </Text>
          </View>
          <Icon name="chevron-right" size="sm" />
        </Pressable>
      </View>
    );
  }
  return (
    <Card surface="subtle" elevation="none" testID="signed-out-account-prompt">
      <View style={styles.content}>
        <Text textStyle="body.sm" color="secondary" testID="signed-out-account-note">
          {CALCULATORS.signedOutAccountNote}
        </Text>
        <Button
          label={CALCULATORS.goToSignIn}
          variant="secondary"
          testID="signed-out-go-to-sign-in"
          onPress={onGoToSignIn}
        />
      </View>
    </Card>
  );
}
