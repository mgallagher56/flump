import { WEB_DELETE } from "@flump/copy/accountData";
import { router, Stack } from "expo-router";
import { isFeatureOn, useFeatures } from "../../../src/data/features";
import { useShell } from "../../../src/navigation/shell";
import { DeleteAccount } from "../../../src/screens/DeleteAccount/DeleteAccount";

/**
 * "Delete your account" (E12 S9): a pushed page, since the platform alert cannot hold the typed
 * phrase. On `deleted` the session gate replaces the whole shell with the confirmation.
 */
export default function DeleteAccountRoute() {
  const shell = useShell();
  const features = useFeatures({ enabled: !shell.offline });
  return (
    <>
      <Stack.Screen options={{ title: WEB_DELETE.heading }} />
      <DeleteAccount
        offline={shell.offline}
        plusOpen={isFeatureOn(features, "plus")}
        onOpenBusiness={() => router.push("/business/people")}
      />
    </>
  );
}
