import { TOKEN_BANNER } from "@flump/copy/connectAi";
import { useEffect, useMemo } from "react";
import { AccessibilityInfo, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Text } from "../Text/Text";
import { createStyles } from "./McpTokenBanner.styles";

export interface McpTokenBannerProps {
  /** Plaintext token shown once in memory after creation. */
  token: string;
  copied: boolean;
  onCopy: () => void;
  testID?: string;
}

/**
 * Positive one-time banner holding a newly created MCP token (E12 S16, plan 9.10j).
 * Stays on screen until the person leaves the screen (web's banner has no dismiss either); never a
 * toast. Its title is announced when it appears, on iOS and Android alike (a live region would
 * reach Android only, and with the announcement it would be read twice there).
 */
export function McpTokenBanner({
  token,
  copied,
  onCopy,
  testID = "new-token-banner",
}: McpTokenBannerProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(TOKEN_BANNER.title);
  }, []);

  return (
    <View accessible={false} style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="label.md" color="positive">
        {TOKEN_BANNER.title}
      </Text>
      <Text textStyle="body.sm">{TOKEN_BANNER.body}</Text>
      <Text selectable tabular textStyle="body.sm" style={styles.code} testID={`${testID}-value`}>
        {token}
      </Text>
      <View style={styles.actions}>
        <Button
          label={copied ? TOKEN_BANNER.copied : TOKEN_BANNER.copy}
          variant="outline"
          size="sm"
          testID={`${testID}-copy`}
          onPress={onCopy}
        />
      </View>
    </View>
  );
}
