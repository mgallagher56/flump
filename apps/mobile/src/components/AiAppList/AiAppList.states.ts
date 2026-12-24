import type { AiAppListProps } from "./AiAppList";

const onChange = () => undefined;

export const aiAppListStates = {
  nothingPicked: { value: null, onChange },
  picked: { value: "claude", onChange },
} satisfies Record<string, AiAppListProps>;
