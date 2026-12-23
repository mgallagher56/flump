import { FEEDBACK_MESSAGE_MAX } from "@flump/api-contract";
import type { FeedbackKind } from "@flump/api-contract";
import { FEEDBACK, FEEDBACK_KIND_OPTIONS } from "@flump/copy/feedback";
import { useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import type { ViewInstance } from "react-native";
import { FieldFrame } from "../../device/keyboardInset";
import type { FieldFrameValue } from "../../device/keyboardInset";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./SendFeedbackForm.styles";

export type SendFeedbackStatus = "editing" | "sending" | "sent" | "failed";

export interface SendFeedbackValues {
  kind: FeedbackKind;
  /** Trimmed. */
  message: string;
}

export interface SendFeedbackFormProps {
  status: SendFeedbackStatus;
  /** Why the last send failed, shown above the buttons while `status` is `failed`. */
  error?: string | null;
  /** No connection: what was typed stays, Send is off, and a note says why. */
  offline?: boolean;
  /** What the form opens with (the dev gallery and the tests). */
  initialKind?: FeedbackKind | null;
  initialMessage?: string;
  onSubmit: (values: SendFeedbackValues) => void;
  /** The kind or the message changed: a failed send's alert goes (back to editing). */
  onEdit?: () => void;
  onClose: () => void;
  /** Defaults to "send-feedback-form". */
  testID?: string;
}

/**
 * Web's "Send feedback" form on a phone (spec 11 Dec 2026, Phone): what it is about (bug, problem
 * or idea, as a radio list), the message (1 to 4,000 characters, several lines) with the spec's
 * note to leave out account numbers and amounts, and web's small print. It sends nothing itself.
 * A failed send keeps what was typed, as the form stays mounted; a sent note replaces the form
 * with the confirmation, read out, and Close.
 */
export function SendFeedbackForm({
  status,
  error = null,
  offline = false,
  initialKind = null,
  initialMessage = "",
  onSubmit,
  onEdit,
  onClose,
  testID = "send-feedback-form",
}: SendFeedbackFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [kind, setKind] = useState<FeedbackKind | null>(initialKind);
  const [message, setMessage] = useState(initialMessage);
  const [tried, setTried] = useState(false);
  // The message, the lines under it, a failed send's alert and the buttons: what the screen brings
  // above the keyboard while the message has focus, so Send is in reach as you type (iPhone device
  // check, 12 Dec 2026). Where it does not all fit (an iPhone SE, large text, the alert showing),
  // its end comes up as far as the message box allows (`keepEnd`), never the box alone.
  const reach = useRef<ViewInstance>(null);
  const reachFrame = useMemo<FieldFrameValue>(() => ({ view: reach, keepEnd: true }), []);
  const sending = status === "sending";

  if (status === "sent") {
    return (
      <View style={styles.base} testID={`${testID}-sent`}>
        <InlineAlert
          tone="info"
          message={`${FEEDBACK.sentTitle}. ${FEEDBACK.sent}`}
          testID={`${testID}-sent-text`}
        />
        <View style={styles.actions}>
          <Button label={FEEDBACK.close} testID={`${testID}-close`} onPress={onClose} />
        </View>
      </View>
    );
  }

  const trimmed = message.trim();
  const kindProblem = kind === null ? FEEDBACK.kindRequired : null;
  const messageProblem = trimmed === "" ? FEEDBACK.messageRequired : null;

  const submit = () => {
    if (sending || offline) {
      return;
    }
    setTried(true);
    const first = kindProblem ?? messageProblem;
    if (first !== null || kind === null) {
      // The field errors appear under each field and are live regions on Android; iOS reads no
      // live region, so the first is announced there only (never twice), as InlineAlert does.
      if (first && Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibility(first);
      }
      return;
    }
    onSubmit({ kind, message: trimmed });
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text>{FEEDBACK.intro}</Text>
      {offline ? (
        <InlineAlert tone="info" message={FEEDBACK.offlineNote} testID={`${testID}-offline`} />
      ) : null}
      <View style={styles.field}>
        <OptionList
          label={FEEDBACK.kindLabel}
          options={FEEDBACK_KIND_OPTIONS}
          value={kind}
          onChange={(next) => {
            setKind(next);
            onEdit?.();
          }}
          busy={sending}
          testID={`${testID}-kind`}
        />
        {tried && kindProblem ? (
          <Text
            textStyle="body.sm"
            color="danger"
            accessibilityLiveRegion="polite"
            testID={`${testID}-kind-error`}
          >
            {kindProblem}
          </Text>
        ) : null}
      </View>
      {/* The small print sits above the message, not between it and Send, so the part the screen
          brings above the keyboard (the message down to Send) is as short as it can be. */}
      <Text textStyle="body.sm" color="secondary">
        {FEEDBACK.smallPrint}
      </Text>
      <View ref={reach} style={styles.reach} testID={`${testID}-reach`}>
        <FormField
          label={FEEDBACK.messageLabel}
          hint={FEEDBACK.privacyHint}
          error={tried ? messageProblem : null}
        >
          {/* Its FormField alone ends at the hint, leaving Send under the keyboard: a multiline
              field has no return key to close it, and dragging the page to Send closes it. */}
          <FieldFrame.Provider value={reachFrame}>
            <TextField
              value={message}
              onChangeText={(text) => {
                setMessage(text);
                onEdit?.();
              }}
              accessibilityLabel={FEEDBACK.messageLabel}
              multiline
              maxLength={FEEDBACK_MESSAGE_MAX}
              editable={!sending}
              testID={`${testID}-message`}
            />
          </FieldFrame.Provider>
        </FormField>
        {status === "failed" ? (
          <InlineAlert message={error ?? FEEDBACK.failed} testID={`${testID}-error`} />
        ) : null}
        <View style={styles.actions}>
          <Button
            label={FEEDBACK.cancel}
            variant="ghost"
            disabled={sending}
            testID={`${testID}-cancel`}
            onPress={onClose}
          />
          <Button
            label={sending ? FEEDBACK.sending : FEEDBACK.send}
            pending={sending}
            disabled={offline}
            testID={`${testID}-send`}
            onPress={submit}
          />
        </View>
      </View>
    </View>
  );
}
