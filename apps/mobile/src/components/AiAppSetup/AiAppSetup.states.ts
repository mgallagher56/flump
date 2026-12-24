import type { AiAppSetupProps } from "./AiAppSetup";

const noop = () => undefined;

const base = {
  serverUrl: "https://api.example.test/mcp",
  guideUrl: "https://example.test/features/ai-connection#setup",
  onCopy: noop,
  onOpenLink: noop,
  open: true,
  onOpenChange: noop,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const aiAppSetupStates = {
  claude: base,
  /** Closed to its heading, as it starts once an app is approved. */
  closed: { ...base, open: false },
  codexCommands: { ...base, initialApp: "codex" },
  geminiNotInTheUk: { ...base, initialApp: "gemini" },
  anotherApp: { ...base, initialApp: "other" },
} satisfies Record<string, AiAppSetupProps>;
