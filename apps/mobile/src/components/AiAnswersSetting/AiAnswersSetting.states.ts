import type { AskStatusResponse } from "@flump/api-contract";
import type { AskClient } from "../../data/ask";
import type { AiAnswersSettingProps } from "./AiAnswersSetting";

const STATUS: AskStatusResponse = {
  enabled: true,
  optedIn: false,
  used: 0,
  limit: 3,
  resetsOn: "2027-01-01",
};

/** A client that reads `status` and saves each choice as asked. */
function aiAnswersClient(status: AskStatusResponse): AskClient {
  return {
    status: async () => status,
    ask: async () => {
      throw new Error("Settings never asks a question");
    },
    setConsent: async (enabled) => ({ ...status, optedIn: enabled }),
  };
}

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const aiAnswersSettingStates = {
  /** Not turned on yet: the hint says what turning it on sends, and to whom. */
  off: { client: aiAnswersClient(STATUS), features: ["ask"] },
  /** Turned on: the hint says turning it off deletes saved answers. */
  on: { client: aiAnswersClient({ ...STATUS, optedIn: true }), features: ["ask"] },
} satisfies Record<string, AiAnswersSettingProps>;
