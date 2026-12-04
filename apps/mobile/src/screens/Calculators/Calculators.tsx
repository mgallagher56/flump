import { Screen } from "../../components/Screen";
import { Text } from "../../components/Text";
import { ToolList } from "../../components/ToolList";
import { CALCULATORS } from "../../copy/calculators";
import { TOOL_DOMAIN_TONE, TOOL_ITEMS } from "../../navigation/toolItems";

export interface CalculatorsProps {
  /** Opens one calculator in the app, by its slug. */
  onOpenTool: (slug: string) => void;
}

const TOOLS = TOOL_ITEMS.map((tool) => ({ ...tool, tone: TOOL_DOMAIN_TONE[tool.domain] }));

/**
 * More's Calculators (`flump://page/tools`, E12 S14), as web's `/tools`: the line under the title
 * (the header carries web's title) and the eight tools in web's order, each opening its own page
 * in the app. Nothing is read, so it shows the same online, offline or restored (ruling 7).
 */
export function Calculators({ onOpenTool }: CalculatorsProps) {
  return (
    <Screen edges={["right", "bottom", "left"]} testID="calculators">
      <Text color="secondary" testID="calculators-description">
        {CALCULATORS.description}
      </Text>
      <ToolList tools={TOOLS} onOpen={onOpenTool} />
    </Screen>
  );
}
