import { EMAIL_CHANGE } from "@flump/copy/emailChange";
import { router, Stack } from "expo-router";
import { useShell } from "../../../src/navigation/shell";
import { ChangeEmail } from "../../../src/screens/ChangeEmail/ChangeEmail";

/** "Change your email", from Profile: a code sent to the new address, then the change. */
export default function ChangeEmailRoute() {
  const shell = useShell();
  return (
    <>
      <Stack.Screen options={{ title: EMAIL_CHANGE.title }} />
      <ChangeEmail
        offline={shell.offline}
        onDone={() => (router.canGoBack() ? router.back() : router.replace("/profile"))}
      />
    </>
  );
}
