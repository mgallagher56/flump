import { CALCULATORS } from "@flump/copy/calculators";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { PageGrid } from "../../components/PageGrid/PageGrid";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { ToolLeadCard } from "../../components/ToolLeadCard/ToolLeadCard";
import { ToolList } from "../../components/ToolList/ToolList";
import { TOOL_GROUPS } from "../../navigation/toolGroups";
import type { ToolGroup } from "../../navigation/toolGroups";
import { findTool, TOOL_DOMAIN_TONE } from "../../navigation/toolItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./Calculators.styles";

export interface CalculatorsProps {
  /** Opens one calculator in the app, by its slug. */
  onOpenTool: (slug: string) => void;
  /** Signed out, the line under the title adds "No account needed." (E12 S17). */
  signedOut?: boolean;
  /** Shown after the list (used by signed-out routes for the sign-in prompt). */
  footer?: ReactNode;
}

/** A section's rows, each with its tool's icon in its domain's colour. */
const rowsOf = ({ rest }: ToolGroup) =>
  rest.flatMap((entry) => {
    const tool = findTool(entry.slug);
    return tool ? [{ ...entry, icon: tool.icon, tone: TOOL_DOMAIN_TONE[tool.domain] }] : [];
  });

/**
 * Calculators (`flump://page/tools` when signed in, `/tools` when signed out, E12 S14 & S17): four
 * sections, each opening with one tool on a picture card and listing the rest as rows (owner,
 * 23 December 2026). On a wide tablet window the sections sit two across. Nothing is read, so it
 * shows the same online, offline or restored (ruling 7).
 */
export function Calculators({ onOpenTool, signedOut = false, footer }: CalculatorsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Screen edges={["right", "bottom", "left"]} column="wide" testID="calculators">
      <Text color="secondary" testID="calculators-description">
        {signedOut ? CALCULATORS.signedOutDescription : CALCULATORS.description}
      </Text>
      <View style={styles.sections}>
        <PageGrid gap="8" testID="calculator-sections">
          {TOOL_GROUPS.map((group) => (
            <View key={group.key} style={styles.section}>
              <Text accessibilityRole="header" textStyle="heading.md">
                {group.heading}
              </Text>
              <ToolLeadCard
                title={group.lead.title}
                description={group.lead.description}
                picture={group.lead.picture}
                tint={group.lead.tint}
                testID={`tool-list-${group.lead.slug}`}
                onPress={() => onOpenTool(group.lead.slug)}
              />
              <ToolList tools={rowsOf(group)} onOpen={onOpenTool} />
            </View>
          ))}
        </PageGrid>
      </View>
      {footer}
    </Screen>
  );
}
