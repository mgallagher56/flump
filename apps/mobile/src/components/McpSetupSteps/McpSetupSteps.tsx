import { HOW_TO_CONNECT } from "@flump/copy/connectAi";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { Text } from "../Text/Text";
import { createStyles } from "./McpSetupSteps.styles";

export interface McpSetupStepsProps {
  serverUrl?: string;
  guideUrl?: string;
  onCopyServerUrl?: () => void;
  onOpenGuide?: () => void;
  initiallyOpen?: boolean;
  testID?: string;
}

/**
 * Closed "How to connect" drawer matching web's `McpConnectionCard` setup panel (E12 S16, plan
 * 9.10j): numbered steps, optional server URL with Copy button, and marketing guide link.
 */
export function McpSetupSteps({
  serverUrl,
  guideUrl,
  onCopyServerUrl,
  onOpenGuide,
  initiallyOpen = false,
  testID = "how-to-connect",
}: McpSetupStepsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <CollapsibleDrawer
      label={HOW_TO_CONNECT.title}
      openLabel={HOW_TO_CONNECT.openLabel}
      initiallyOpen={initiallyOpen}
      testID={testID}
    >
      <View style={styles.panel} testID="set-up-panel">
        <View style={styles.steps}>
          {HOW_TO_CONNECT.steps.map((step, index) => (
            <View key={step} style={styles.stepRow}>
              <Text tabular textStyle="body.sm" color="secondary">
                {`${index + 1}.`}
              </Text>
              <Text textStyle="body.sm" color="secondary" style={styles.stepText}>
                {step}
              </Text>
            </View>
          ))}
        </View>

        {serverUrl ? (
          <View style={styles.serverRow}>
            <Text
              selectable
              textStyle="body.sm"
              color="primary"
              style={styles.serverUrl}
              testID="mcp-server-url"
            >
              {serverUrl}
            </Text>
            {onCopyServerUrl ? (
              <Button
                label={HOW_TO_CONNECT.copyAddress}
                accessibilityLabel={HOW_TO_CONNECT.copyAddressLabel}
                variant="outline"
                size="sm"
                testID="copy-mcp-server-url"
                onPress={onCopyServerUrl}
              />
            ) : null}
          </View>
        ) : null}

        {guideUrl && onOpenGuide ? (
          <View style={styles.guideWrap}>
            <Button
              label={HOW_TO_CONNECT.guideLink}
              accessibilityRole="link"
              variant="link"
              size="inline"
              testID="mcp-guide-link"
              onPress={onOpenGuide}
            />
          </View>
        ) : null}
      </View>
    </CollapsibleDrawer>
  );
}
