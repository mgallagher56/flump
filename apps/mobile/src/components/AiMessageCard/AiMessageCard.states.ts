import type { AiMessageCardProps } from "./AiMessageCard";

export const aiMessageCardStates = {
  start: {},
  whole: { initialOpen: true },
} satisfies Record<string, AiMessageCardProps>;
