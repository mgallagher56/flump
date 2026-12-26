import { createHash } from "node:crypto";
import { AcceptPlusInvitationResponse, PlusInvitationPreviewResponse } from "@flump/api-contract";
import { PLUS_FOR_TWO_JOIN } from "@flump/copy/plusForTwo";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { PLUS_JOIN_MARK_FIELD, PlusJoin } from "~/features/plus/components/PlusJoin/PlusJoin";
import type { PlusJoinOutcome } from "~/features/plus/components/PlusJoin/PlusJoin";
import { plusInviteCookie } from "~/features/plus/plus-invite-cookie.server";
import { PLAN_SETTINGS_PATH } from "~/features/sign-in/returnPaths";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";

export const meta: MetaFunction = ({ error }) => [
  { title: `${error ? "We cannot find that page" : PLUS_FOR_TWO_JOIN.title} | Flump` },
];

type PlusJoinData = { outcome: PlusJoinOutcome; hasOwnPlus: boolean; linkMark: string };

/**
 * Says which link the page is about, without the token. The form sends it back, so a link opened in
 * another tab meanwhile (which replaces the cookie) is never the one accepted.
 */
const markOf = (token: string) => createHash("sha256").update(`plus-join:${token}`).digest("hex");

/** The outcome for a refused preview or accept, or a thrown response for anything else. */
function outcomeFor(error: unknown): Exclude<PlusJoinOutcome, "ready"> {
  const status = error instanceof BackendError ? error.status : undefined;
  if (status === 410 && error instanceof BackendError && error.code === "invite_unusable") {
    return "unusable";
  }
  if (status === 409) {
    return "already";
  }
  if (status === 429) {
    return "busy";
  }
  throwRouteError(error);
}

async function signedInToken(args: LoaderFunctionArgs | ActionFunctionArgs) {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/plus-sharing"));
  }
  return accessToken;
}

/** An outcome that ends here. The cookie stays when busy, so opening the page again later works. */
const ended = (outcome: Exclude<PlusJoinOutcome, "ready">, request: Request) =>
  data<PlusJoinData>(
    { outcome, hasOwnPlus: false, linkMark: "" },
    {
      headers: {
        "Cache-Control": "no-store",
        ...(outcome !== "busy" && { "Set-Cookie": plusInviteCookie.clear(request) }),
      },
    },
  );

/**
 * Where a link lands once its token is in the cookie (`plus.join.$token.tsx`). Says what joining
 * does, checked by the backend without using the link up. The area gate and the backend both answer
 * "coming soon" while `plusForTwo` is off.
 */
export const loader = async (args: LoaderFunctionArgs) => {
  const { request } = args;
  const accessToken = await signedInToken(args);
  const token = plusInviteCookie.read(request);
  if (!token) {
    return ended("unusable", request);
  }
  try {
    const { hasOwnPlus } = await backendFetch("/plus-sharing/invitations/preview", {
      accessToken,
      method: "POST",
      body: { token },
      idempotencyKey: false,
      signal: request.signal,
      schema: PlusInvitationPreviewResponse,
    });
    return data<PlusJoinData>(
      { outcome: "ready", hasOwnPlus, linkMark: markOf(token) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return ended(outcomeFor(error), request);
  }
};

/** Accepting: the link works once, and this account then has the second place. */
export const action = async (args: ActionFunctionArgs) => {
  const { request } = args;
  const accessToken = await signedInToken(args);
  const token = plusInviteCookie.read(request);
  const form = await request.formData();
  if (!token || form.get(PLUS_JOIN_MARK_FIELD) !== markOf(token)) {
    return ended("unusable", request);
  }
  try {
    await backendFetch("/plus-sharing/invitations/accept", {
      accessToken,
      method: "POST",
      body: { token },
      idempotencyKey: false,
      schema: AcceptPlusInvitationResponse,
    });
  } catch (error) {
    return ended(outcomeFor(error), request);
  }
  return redirect(PLAN_SETTINGS_PATH, {
    headers: { "Set-Cookie": plusInviteCookie.clear(request), "Cache-Control": "no-store" },
  });
};

export default function PlusJoinRoute() {
  const loaded = useLoaderData<typeof loader>();
  const acted = useActionData<typeof action>();
  return (
    <PlusJoin
      hasOwnPlus={loaded.hasOwnPlus}
      linkMark={loaded.linkMark}
      joining={useNavigation().state !== "idle"}
      outcome={acted?.outcome ?? loaded.outcome}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
