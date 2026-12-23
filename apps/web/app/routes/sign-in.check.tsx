/**
 * The human check on its own, for the phone app's sign-in screen to
 * show in a small web view. It hands the answer to the app and does nothing else.
 */
import type { HumanCheckMessage } from "@flump/api-contract";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, useLoaderData } from "react-router";
import { FOCUSED_SHELL_HANDLE } from "~/features/onboarding/focusedShell";
import { HumanCheck } from "~/features/sign-in/components/HumanCheck/HumanCheck";
import { isOwnSignInOn } from "~/features/sign-in/signInSwitch.server";
import { humanCheckContext } from "~/security/csp.server";

export const meta: MetaFunction = () => [{ title: "Check | Flump" }];

/** Only the check: the app's web view is too small for the site's header. */
export const handle = FOCUSED_SHELL_HANDLE;

export const loader = async ({ context }: LoaderFunctionArgs) => {
  if (!isOwnSignInOn(process.env)) {
    throw data(null, { status: 404 });
  }
  context.set(humanCheckContext, true);
  return data(
    { siteKey: process.env.TURNSTILE_SITE_KEY ?? "" },
    { headers: { "Cache-Control": "no-store" } },
  );
};

declare global {
  interface Window {
    /** Put there by the phone app's web view. */
    ReactNativeWebView?: { postMessage(message: string): void };
  }
}

function tellApp(message: HumanCheckMessage) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(message));
}

export default function SignInCheckRoute() {
  const { siteKey } = useLoaderData<typeof loader>();
  return (
    <HumanCheck
      siteKey={siteKey}
      onChange={(state, token) => tellApp(state === "answered" ? { state, token } : { state })}
      onInteractive={() => tellApp({ state: "interactive" })}
    />
  );
}
