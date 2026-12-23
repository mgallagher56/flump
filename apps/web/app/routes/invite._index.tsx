import { Button, DocumentIllustration, EmptyState, PageBody } from "@repo/ui";
import { configure, getSignUpUrl } from "@workos-inc/authkit-react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, Link, redirect, useLoaderData } from "react-router";
import { clearInviteCookie, readInviteCookie } from "~/features/invites/invite-cookie.server";
import { redeemInvite } from "~/features/invites/redeem-invite.server";
import { isOwnSignInOn, toSignIn } from "~/features/sign-in/signInSwitch.server";
import { isInviteOnly } from "~/services/beta-mode.server";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";
import { isDevSessionEnabled } from "~/utils/devSession.server";

export const meta: MetaFunction = () => [{ title: "Invite | Flump" }];

type InviteOutcome = "already-member" | "unusable" | "busy";

/**
 * Where an invite link lands once its token is in the cookie (`invite.$token.tsx`).
 * - While anyone may sign up there is nothing to redeem: on to the app, which asks a signed-out
 *   person to sign in. The link stays unused.
 * - Signed out: off to sign-up (the one way to sign-up while the beta is invite-only), coming back
 *   here once signed in. Someone with an account can switch to sign-in on that screen.
 * - Signed in: the backend redeems the invite as this person, the cookie is cleared, and the app
 *   opens. Someone who already had access is told so, and that opening the link did not use it. A link that cannot be used (used, cancelled, expired) gets
 *   one plain page.
 */
export const loader = async (args: LoaderFunctionArgs) => {
  const { request } = args;
  const token = readInviteCookie(request);
  const headers = { "Set-Cookie": clearInviteCookie(request), "Cache-Control": "no-store" };
  if (!(await isInviteOnly())) {
    return redirect("/app", { headers });
  }
  if (!token) {
    return data({ outcome: "unusable" as InviteOutcome }, { headers });
  }

  const session = await getAuthSession(args, { ensureSignedIn: false });
  if (!session.accessToken) {
    // Keep the cookie: it is needed again when sign-up comes back here.
    if (isDevSessionEnabled(process.env)) {
      return redirect("/login");
    }
    if (isOwnSignInOn(process.env)) {
      return toSignIn("/invite");
    }
    const url = new URL(request.url);
    if (
      process.env.NODE_ENV === "development" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1")
    ) {
      configure((key: string) =>
        key === "WORKOS_REDIRECT_URI" ? `${url.origin}/callback` : process.env[key],
      );
    }
    const signUp = await getSignUpUrl("/invite", request);
    return redirect(signUp.url, { headers: signUp.headers });
  }

  let outcome: Awaited<ReturnType<typeof redeemInvite>>;
  try {
    outcome = await redeemInvite(session.accessToken, token, request.signal);
  } catch (error) {
    throwRouteError(error);
  }
  if (outcome === "joined") {
    return redirect("/app", { headers });
  }
  return data({ outcome: outcome as InviteOutcome }, { headers });
};

const COPY: Record<InviteOutcome, { title: string; description: string }> = {
  "already-member": {
    title: "You already have access",
    description:
      "Opening this invite link did not use it up. If it was meant for someone else, they can still try it.",
  },
  unusable: {
    title: "This invite link cannot be used",
    description:
      "It may have been used already, cancelled or expired. Ask the person who sent it for a new one.",
  },
  busy: {
    title: "We could not use this invite link right now",
    description: "Wait a few minutes, then open the link again.",
  },
};

export default function InviteRoute() {
  const { outcome } = useLoaderData<typeof loader>();
  const copy = COPY[outcome];
  return (
    <PageBody>
      <EmptyState
        action={
          outcome === "already-member" ? (
            <Button asChild>
              <Link to="/app">Go to the app</Link>
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link to="/">Go to the home page</Link>
            </Button>
          )
        }
        description={copy.description}
        headingLevel="h1"
        id="invite-outcome"
        illustration={<DocumentIllustration scene="empty-accounts" size="sm" />}
        title={copy.title}
      />
    </PageBody>
  );
}
