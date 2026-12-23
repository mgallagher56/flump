import { CALCULATORS } from "@flump/copy/calculators";
import type { ReactNode } from "react";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { ToolList } from "../../components/ToolList/ToolList";
import { TOOL_DOMAIN_TONE, TOOL_ITEMS } from "../../navigation/toolItems";

export interface CalculatorsProps {
  /** Opens one calculator in the app, by its slug. */
  onOpenTool: (slug: string) => void;
  /** Signed-out route uses web's full line with "No account needed." (E12 S17). */
  signedOut?: boolean;
  /** Shown after the list (used by signed-out routes for the sign-in prompt). */
  footer?: ReactNode;
}

const TOOLS = TOOL_ITEMS.map((tool) => ({ ...tool, tone: TOOL_DOMAIN_TONE[tool.domain] }));

/**
 * Calculators (`flump://page/tools` when signed in, `/tools` when signed out, E12 S14 & S17),
 * as web's `/tools`: the line under the title (the header carries web's title) and the eleven
 * tools in web's order, each opening its own page in the app. On a wide tablet window the page runs
 * wide and the tools sit two across (tablet plan, piece 3). Nothing is read, so it shows the same
 * online, offline or restored (ruling 7).
 */
export function Calculators({ onOpenTool, signedOut = false, footer }: CalculatorsProps) {
  return (
    <Screen edges={["right", "bottom", "left"]} column="wide" testID="calculators">
      <Text color="secondary" testID="calculators-description">
        {signedOut ? CALCULATORS.signedOutDescription : CALCULATORS.description}
      </Text>
      <ToolList tools={TOOLS} onOpen={onOpenTool} />
      {footer}
    </Screen>
  );
}
