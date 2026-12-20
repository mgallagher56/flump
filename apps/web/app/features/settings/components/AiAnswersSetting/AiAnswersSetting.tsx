import type { AskStatusResponse } from "@flump/api-contract";
import { LiveRegion, Switch } from "@repo/ui";
import { useEffect, useState } from "react";
import type { FC } from "react";
import { askClient, askFlagOn } from "~/features/ask/askClient";
import type { AskClient } from "~/features/ask/askClient";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { aiAnswersRecipe } from "./AiAnswersSetting.styles";

const AI_ANSWERS_COPY = {
  label: "AI answers",
  hintOn:
    "Answers to Flump's questions on a page are written by AI from your figures. Turning this off deletes your saved answers.",
  hintOff:
    "Lets you ask Flump's questions on a page. The figures on that page are sent, rounded, to Anthropic, which runs Claude.",
  turnedOff: "AI answers turned off. Your saved answers were deleted.",
  turnedOn: "AI answers turned on.",
  failed: "We could not save this choice. Nothing has changed. Try again.",
} as const;

export interface AiAnswersSettingProps {
  /** The calls it makes. The real `/api` client unless a story or test passes its own. */
  client?: AskClient;
}

/**
 * Settings' "AI answers" switch (in-app AI questions, design 19 December 2026): the same opt-in
 * the page help's consent step turns on. Shown only while AI questions are open to this person;
 * turning it off deletes every saved answer, and says so.
 */
export const AiAnswersSetting: FC<AiAnswersSettingProps> = ({ client = askClient }) => {
  const classes = aiAnswersRecipe();
  const flagOn = askFlagOn(useRolloutFeatures());
  const [status, setStatus] = useState<AskStatusResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!flagOn) {
      return;
    }
    const controller = new AbortController();
    client
      .status(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setStatus(next);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [client, flagOn]);

  if (!flagOn || !status?.enabled) {
    return null;
  }

  const change = async (enabled: boolean) => {
    setSaving(true);
    setMessage(null);
    try {
      setStatus(await client.setConsent(enabled));
      setMessage(enabled ? AI_ANSWERS_COPY.turnedOn : AI_ANSWERS_COPY.turnedOff);
    } catch {
      setMessage(AI_ANSWERS_COPY.failed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={classes.root} data-testid="settings-ai-answers" id="settings-ai-answers">
      <Switch
        checked={status.optedIn}
        disabled={saving}
        hint={status.optedIn ? AI_ANSWERS_COPY.hintOn : AI_ANSWERS_COPY.hintOff}
        id="ai-answers-switch"
        label={AI_ANSWERS_COPY.label}
        onChange={(e) => void change(e.target.checked)}
      />
      <div data-testid="ai-answers-message" id="ai-answers-message">
        {/* Each choice's result is spoken once; cleared at each change, so a repeat is spoken too. */}
        <LiveRegion
          announceInitial
          className={classes.message}
          debounceMs={0}
          message={message ?? ""}
        />
      </div>
    </div>
  );
};
