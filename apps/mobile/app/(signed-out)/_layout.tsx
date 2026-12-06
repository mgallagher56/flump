import { Stack } from "expo-router";
import { CALCULATORS } from "../../src/copy/calculators";
import { useReturnToSignIn } from "../../src/navigation/signedOutReturn";
import { useSignedOutStackOptions } from "../../src/navigation/stackOptions";

/**
 * Signed-out calculators stack (E12 S17), outside `(app)` and outside `SessionGate`: holds no
 * session, API client or offline cache. Back on `/tools` returns to `SignIn` (`/`).
 */
export default function SignedOutLayout() {
  const returnToSignIn = useReturnToSignIn("layout");
  const screenOptions = useSignedOutStackOptions(returnToSignIn);
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="tools/index" options={{ title: CALCULATORS.title }} />
      {/* The tool screen sets its own title once the slug resolves. */}
      <Stack.Screen name="tools/[slug]" />
    </Stack>
  );
}
