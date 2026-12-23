import { TOOL_GROUPS } from "../../navigation/toolGroups";
import type { ToolTint } from "../../navigation/toolGroups";
import type { ToolLeadCardProps } from "./ToolLeadCard";

const noop = () => {};

const leadIn = (tint: ToolTint): ToolLeadCardProps => {
  const group = TOOL_GROUPS.find(({ lead }) => lead.tint === tint);
  if (!group) {
    throw new Error(`No section leads with ${tint}`);
  }
  const { title, description, picture } = group.lead;
  return { title, description, picture, tint, onPress: noop };
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const toolLeadCardStates = {
  teal: leadIn("teal"),
  rose: leadIn("rose"),
  violet: leadIn("violet"),
  sky: leadIn("sky"),
} satisfies Record<string, ToolLeadCardProps>;
