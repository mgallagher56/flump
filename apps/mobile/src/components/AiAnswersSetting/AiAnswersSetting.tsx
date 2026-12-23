import { AI_ANSWERS_COPY } from "@flump/api-contract";
import type { AskStatusResponse } from "@flump/api-contract";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { askFlagOn, isAiDataAccessRequired, isAskClosed } from "../../data/ask";
import type { AskClient } from "../../data/ask";
import type { RolloutFeatures } from "../../data/features";
import { useAnnounceOnIos } from "../../device/announceOnIos";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./AiAnswersSetting.styles";

export interface AiAnswersSettingProps {
  /** The calls it makes: the app's clients (`useAskClient`), or the gallery's or a test's own. */
  client: AskClient;
  /** The rollout flags as read (`useFeatures`); unknown (null) counts as off for AI questions. */
  features: RolloutFeatures;
  /** No connection: the switch is disabled and nothing is sent. */
  offline?: boolean;
}

/**
 * The "AI answers" switch on Settings, Data (web's `AiAnswersSetting` in privacy choices; design
 * 19 December 2026): the same opt-in the page help's consent step turns on. Shown only once the
 * `ask` flag is known to be on and the backend says AI questions are open to this person. Turning
 * it off deletes every saved answer on the backend, and the line under it says so.
 */
export function AiAnswersSetting({ client, features, offline = false }: AiAnswersSettingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const flagOn = askFlagOn(features);
  const [status, setStatus] = useState<AskStatusResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Read out on iOS; the line's live region reaches Android only.
  useAnnounceOnIos(message);

  useEffect(() => {
    if (!flagOn || offline || status) {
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
  }, [client, flagOn, offline, status]);

  if (!flagOn || !status?.enabled) {
    return null;
  }

  const change = async (enabled: boolean) => {
    setSaving(true);
    setMessage(null);
    try {
      setStatus(await client.setConsent(enabled));
      setMessage(enabled ? AI_ANSWERS_COPY.turnedOn : AI_ANSWERS_COPY.turnedOff);
    } catch (error) {
      if (isAskClosed(error)) {
        // The area closed since the status was read: the switch goes, as on the page help.
        setStatus((s) => s && { ...s, enabled: false });
      } else if (isAiDataAccessRequired(error)) {
        setMessage(AI_ANSWERS_COPY.dataAccessRequired);
      } else {
        setMessage(AI_ANSWERS_COPY.failed);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.base} testID="settings-ai-answers">
      <Switch
        quietState
        label={AI_ANSWERS_COPY.label}
        hint={status.optedIn ? AI_ANSWERS_COPY.hintOn : AI_ANSWERS_COPY.hintOff}
        value={status.optedIn}
        busy={saving}
        disabled={offline}
        testID="ai-answers-switch"
        onValueChange={(next) => void change(next)}
      />
      {message ? (
        <Text
          textStyle="body.sm"
          color="secondary"
          accessibilityLiveRegion="polite"
          testID="ai-answers-message"
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}
