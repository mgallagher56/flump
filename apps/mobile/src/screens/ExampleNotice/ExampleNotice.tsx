import { EXAMPLE_NOTICE } from "@flump/copy/example";
import { useMemo } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./ExampleNotice.styles";

export interface ExampleNoticeProps {
  onCreateAccount: () => void;
  onKeepLooking: () => void;
}

/** In place of a page that is a form or a setting, while somebody looks around with an example. */
export function ExampleNotice({ onCreateAccount, onKeepLooking }: ExampleNoticeProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Screen edges={["right", "bottom", "left"]} testID="example-notice">
      <Card>
        <Text accessibilityRole="header" textStyle="heading.md">
          {EXAMPLE_NOTICE.title}
        </Text>
        <Text color="secondary">{EXAMPLE_NOTICE.message}</Text>
        <View style={styles.actions}>
          <Button label={EXAMPLE_NOTICE.createAccount} onPress={onCreateAccount} />
          <Button label={EXAMPLE_NOTICE.keepLooking} variant="secondary" onPress={onKeepLooking} />
        </View>
      </Card>
    </Screen>
  );
}
