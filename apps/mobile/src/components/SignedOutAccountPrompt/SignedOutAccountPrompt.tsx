import { CALCULATORS } from "@flump/copy/calculators";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { Text } from "../Text/Text";
import { createStyles } from "./SignedOutAccountPrompt.styles";

export interface SignedOutAccountPromptProps {
  /** Returns to the sign-in screen, where a person can sign in or create an account. */
  onGoToSignIn: () => void;
}

/**
 * Footnote on the signed-out calculators screens (E12 S17): tells a visitor they can sign in or
 * create an account to save their own figures, and offers one quiet action back to sign-in.
 */
export function SignedOutAccountPrompt({ onGoToSignIn }: SignedOutAccountPromptProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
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
