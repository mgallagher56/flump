import { router, Stack, useLocalSearchParams } from "expo-router";
import { FEEDBACK } from "../../src/copy/feedback";
import { useShell } from "../../src/navigation/shell";
import { SendFeedback } from "../../src/screens/SendFeedback/SendFeedback";

const close = () => (router.canGoBack() ? router.back() : router.replace("/more"));

/**
 * "Send feedback" (spec 11 Dec 2026, Phone): opened from More's row with `?from=more`, the screen
 * name sent as the note's source (`mobile.more`). Restored offline, the form says nothing can be
 * sent yet and keeps what is typed.
 */
export default function SendFeedbackRoute() {
  const shell = useShell();
  const { from } = useLocalSearchParams<{ from?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: FEEDBACK.title }} />
      <SendFeedback from={from ?? null} offline={shell.offline} onClose={close} />
    </>
  );
}
