import { createElement } from "react";
import { Text } from "../Text/Text";
import type { ShownSectionProps } from "./ShownSection";

export const shownSectionStates = {
  section: { onShowAt: () => undefined, children: createElement(Text, null, "Goals in order") },
} satisfies Record<string, ShownSectionProps>;
