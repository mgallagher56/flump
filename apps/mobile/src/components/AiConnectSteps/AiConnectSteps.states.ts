import { aiSetUpSteps } from "@flump/copy/aiSetUp";
import type { AiConnectStepsProps } from "./AiConnectSteps";

const ADDRESS = "https://api.flump.io/mcp";
const onCopy = () => undefined;

export const aiConnectStepsStates = {
  claude: { steps: aiSetUpSteps("claude", ADDRESS, true), onCopy },
  codex: { steps: aiSetUpSteps("codex", ADDRESS, true), onCopy },
  chatgpt: { steps: aiSetUpSteps("chatgpt", ADDRESS, true), onCopy },
  another: { steps: aiSetUpSteps("other", ADDRESS, true), onCopy },
} satisfies Record<string, AiConnectStepsProps>;
