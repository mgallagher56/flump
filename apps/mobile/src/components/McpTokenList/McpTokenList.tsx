import { useMemo } from "react";
import { View } from "react-native";
import { AI_CONNECTIONS, TOKEN_ROW } from "../../copy/connectAi";
import { WRITE_STAGE_SCOPE } from "../../data/mcpTokens";
import type { McpTokenItem } from "../../data/mcpTokens";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { createStyles } from "./McpTokenList.styles";

export interface McpTokenListProps {
  tokens: ReadonlyArray<McpTokenItem>;
  onDisconnect: (token: McpTokenItem) => void;
  testID?: string;
}

/**
 * Lists AI connection tokens with masked prefix, neutral badges, usage counts and Disconnect on
 * active rows (E12 S16, plan 9.10j). Renders nothing when empty, matching web's `McpConnectionCard`.
 */
export function McpTokenList({
  tokens,
  onDisconnect,
  testID = "active-tokens-table",
}: McpTokenListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  if (tokens.length === 0) {
    return null;
  }

  return (
    <View
      accessibilityRole="list"
      accessibilityLabel={AI_CONNECTIONS.tokenListLabel}
      style={styles.list}
      testID={testID}
    >
      {tokens.map((tok) => {
        const statusLabel = tok.isRevoked
          ? TOKEN_ROW.disconnected
          : tok.isExpired
            ? TOKEN_ROW.expired
            : TOKEN_ROW.active;
        const active = !tok.isRevoked && !tok.isExpired;

        return (
          <View key={tok.id} style={styles.row} testID={`token-row-${tok.id}`}>
            <View style={styles.header}>
              <Text textStyle="label.md" style={styles.name}>
                {tok.name}
              </Text>
              <StatusBadge label={statusLabel} tone="neutral" />
            </View>

            <Text tabular textStyle="body.sm" color="secondary" style={styles.prefix}>
              {tok.tokenPrefix}
            </Text>

            <View style={styles.badges}>
              <StatusBadge
                label={tok.anonymizeInstitutions ? TOKEN_ROW.namesHidden : TOKEN_ROW.namesShown}
                tone="neutral"
              />
              {tok.scopes.includes(WRITE_STAGE_SCOPE) ? (
                <StatusBadge label={TOKEN_ROW.canPrepareImports} tone="neutral" />
              ) : null}
            </View>

            <View style={styles.usage}>
              <Text tabular textStyle="body.sm" color="muted">
                {tok.lastUsedAt ? TOKEN_ROW.lastUsed(tok.lastUsedAt) : TOKEN_ROW.notUsedYet}
              </Text>
              <Text tabular textStyle="body.sm" color="muted">
                {TOKEN_ROW.requestCount(tok.totalToolCalls)}
              </Text>
            </View>

            {active ? (
              <View style={styles.action}>
                <Button
                  label={TOKEN_ROW.disconnect}
                  accessibilityLabel={TOKEN_ROW.disconnectLabel(tok.name)}
                  variant="dangerSubtle"
                  size="sm"
                  testID={`revoke-token-${tok.id}`}
                  onPress={() => onDisconnect(tok)}
                />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
