import { router, Stack, useLocalSearchParams } from "expo-router";
import { SignedOutAccountPrompt } from "../../../src/components/SignedOutAccountPrompt/SignedOutAccountPrompt";
import { loadSiteConfig } from "../../../src/config";
import { useReturnToSignIn } from "../../../src/navigation/signedOutReturn";
import { findTool, toolWebRoute } from "../../../src/navigation/toolItems";
import { webLink } from "../../../src/navigation/webLink";
import { Calculator } from "../../../src/screens/Calculator/Calculator";
import { PageNotFound } from "../../../src/screens/PageNotFound/PageNotFound";

/**
 * One public calculator when signed out (E12 S17), matching web's `/tools/<slug>`. Never reads
 * saved pay or saved figures, and sends nothing over the network.
 */
export default function SignedOutCalculatorRoute() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const tool = findTool(slug ?? "");
  const returnToSignIn = useReturnToSignIn("screen");
  if (!tool) {
    return (
      <>
        <Stack.Screen options={{ title: "" }} />
        <PageNotFound way="calculators" onGo={() => router.replace("/tools")} />
      </>
    );
  }
  const site = loadSiteConfig();
  const guide = site ? webLink(site, toolWebRoute(tool.slug)) : null;
  return (
    <>
      <Stack.Screen options={{ title: tool.title }} />
      <Calculator
        key={tool.slug}
        slug={tool.slug}
        guide={guide}
        footer={<SignedOutAccountPrompt onGoToSignIn={returnToSignIn} />}
      />
    </>
  );
}
