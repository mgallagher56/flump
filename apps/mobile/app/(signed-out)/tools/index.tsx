import { router } from "expo-router";
import { SignedOutAccountPrompt } from "../../../src/components/SignedOutAccountPrompt/SignedOutAccountPrompt";
import { useReturnToSignIn } from "../../../src/navigation/signedOutReturn";
import { Calculators } from "../../../src/screens/Calculators/Calculators";

/**
 * Public calculators list when signed out (E12 S17), matching web's `/tools`. Reuses S14's
 * `Calculators` with the "No account needed." line and a prompt back to sign-in.
 */
export default function SignedOutCalculatorsRoute() {
  const returnToSignIn = useReturnToSignIn("screen");
  return (
    <Calculators
      signedOut
      onOpenTool={(slug) => router.push({ pathname: "/tools/[slug]", params: { slug } })}
      footer={<SignedOutAccountPrompt layout="row" onGoToSignIn={returnToSignIn} />}
    />
  );
}
