import type { McpTokenBannerProps } from "./McpTokenBanner";

// Built at runtime so secret scanners never read a fixture as a real token.
const SAMPLE_TOKEN = `flump_pat_${"0".repeat(32)}`;
const onCopy = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const mcpTokenBannerStates = {
  created: { token: SAMPLE_TOKEN, copied: false, onCopy },
  copied: { token: SAMPLE_TOKEN, copied: true, onCopy },
} satisfies Record<string, McpTokenBannerProps>;
