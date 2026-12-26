import { Button, DocumentIllustration, EmptyState } from "@repo/ui";
import { css } from "@repo/ui/styled-system/css";
import { authLoader, configure } from "@workos-inc/authkit-react-router";
import type { LoaderFunctionArgs } from "react-router";
import { redirect, useLoaderData } from "react-router";
import { startWebSignIn } from "~/features/auto-sign-out/webSignIn.server";
import { sessionPresenceCookie } from "~/security/session-cookies.server";
import { legacySessionCookieClear } from "~/utils/sessionPolicy.server";
import { APP_VERSION, feedbackMailto } from "~/utils/support";

const callbackRoot = css({
  maxWidth: "560px",
  marginX: "auto",
  paddingX: "16px",
  paddingY: { base: "24px", md: "64px" },
});

const callbackReport = css({
  fontSize: "sm",
  color: "primary",
  textDecoration: "underline",
  textUnderlineOffset: "2px",
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
});

export const loader = async (args: LoaderFunctionArgs) => {
  const request = args.request;
  const url = new URL(request.url);
  if (!url.searchParams.get("code")) {
    return redirect("/login");
  }

  if (
    process.env.NODE_ENV === "development" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1")
  ) {
    configure((key: string) => {
      if (key === "WORKOS_REDIRECT_URI") {
        return `${url.origin}/callback`;
      }
      return process.env[key];
    });
  }

  let started: Array<string> = [];
  const response = await authLoader({
    returnPathname: "/app",
    onSuccess: async ({ user, accessToken }) => {
      started = await startWebSignIn(request, { userId: user.id, accessToken });
    },
  })(args);
  if (response instanceof Response) {
    const headers = new Headers(response.headers);
    headers.append("Set-Cookie", sessionPresenceCookie(request));
    for (const cookie of started) {
      headers.append("Set-Cookie", cookie);
    }
    const legacyClear = legacySessionCookieClear(process.env);
    if (legacyClear) {
      headers.append("Set-Cookie", legacyClear);
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  return response;
};

/**
 * Sign-in failure. The provider's own message is never shown: it can carry codes and internals,
 * so the page says what happened in plain words and offers a way to start again.
 */
export default function CallbackRoute() {
  const data = useLoaderData<typeof loader>() as { error?: unknown } | null;
  if (!data?.error) {
    return null;
  }
  return (
    <div className={callbackRoot}>
      <EmptyState
        action={
          <Button asChild variant="primary">
            <a href="/login">Sign in again</a>
          </Button>
        }
        // The error replaces the whole page, so its heading is the page's h1.
        headingLevel="h1"
        description="You are not signed in. Try again and tell us if it keeps happening."
        id="callback-error"
        illustration={<DocumentIllustration scene="not-found-app" />}
        orbs={false}
        secondaryAction={
          <a className={callbackReport} href={feedbackMailto("/callback", APP_VERSION)}>
            Report this problem
          </a>
        }
        title="We could not sign you in"
      />
    </div>
  );
}
