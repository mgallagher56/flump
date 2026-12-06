import type { McpSetupStepsProps } from "./McpSetupSteps";

const noop = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const mcpSetupStepsStates = {
  closed: {
    serverUrl: "https://api.example.test/mcp",
    guideUrl: "https://example.test/features/ai-connection#setup",
    onCopyServerUrl: noop,
    onOpenGuide: noop,
  },
  open: {
    serverUrl: "https://api.example.test/mcp",
    guideUrl: "https://example.test/features/ai-connection#setup",
    onCopyServerUrl: noop,
    onOpenGuide: noop,
    initiallyOpen: true,
  },
} satisfies Record<string, McpSetupStepsProps>;
