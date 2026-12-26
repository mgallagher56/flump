import { createHash } from "node:crypto";
import {
  AI_DATA_SET_NAME,
  AiDataAccessResponse,
  ApproveMcpSignInResponse,
} from "@flump/api-contract";
import type { ApproveMcpSignInRequest } from "@flump/api-contract";
import { APPROVE_SIGN_IN } from "@flump/copy/connectAi";
import type { ApproveSignInProblem } from "@flump/copy/connectAi";
import { useHydrated } from "@repo/ui";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { z } from "zod";
import {
  aiSignInCookie,
  assertAiSignInOn,
} from "~/features/ai-connections/ai-sign-in-cookie.server";
import {
  appHost,
  SIGN_IN_ANSWER_FIELD,
  SIGN_IN_MARK_FIELD,
} from "~/features/ai-connections/approveSignIn";
import { ApproveSignIn } from "~/features/ai-connections/components/ApproveSignIn/ApproveSignIn";
import { isBackendStatus } from "~/features/household/household.server";
import { FOCUSED_SHELL_HANDLE } from "~/features/onboarding/focusedShell";
import { APPROVE_SIGN_IN_PATH } from "~/features/sign-in/returnPaths";
import { readAccountEmail } from "~/services/account-email.server";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: APPROVE_SIGN_IN.pageTitle }];

export const handle = FOCUSED_SHELL_HANDLE;

const APPROVE_TIMEOUT_MS = 25_000;

const NO_STORE = { "Cache-Control": "no-store" };

const markOf = ({ externalAuthId, clientId }: ApproveMcpSignInRequest, userId: string) =>
  createHash("sha256").update(`ai-sign-in:${externalAuthId}:${clientId}:${userId}`).digest("hex");

const SessionUser = z.object({ id: z.string() });

async function personOf(args: LoaderFunctionArgs | ActionFunctionArgs) {
  assertAiSignInOn();
  const session = await getAuthSession(args, { ensureSignedIn: false });
  const user = SessionUser.safeParse(session.user);
  if (!session.accessToken || !user.success) {
    throw redirect(`/login?${new URLSearchParams({ returnTo: APPROVE_SIGN_IN_PATH })}`, {
      headers: NO_STORE,
    });
  }
  return { accessToken: session.accessToken, userId: user.data.id };
}

const REFUSALS: ReadonlyArray<readonly [number, string | undefined, ApproveSignInProblem]> = [
  [410, "sign_in_expired", "ended"],
  [409, "ai_data_access_required", "needsData"],
  [403, "recent_login_required", "signInAgain"],
  [403, "plus_required", "needsPlus"],
  [403, "client_not_allowed", "notAllowed"],
  [403, "connect_ai_unavailable", "unavailable"],
  [404, undefined, "ended"],
  [429, undefined, "busy"],
  [503, undefined, "unavailable"],
];

function outcomeFor(error: unknown): ApproveSignInProblem {
  if (error instanceof BackendError && error.kind === "unavailable") {
    return "unavailable";
  }
  const known = REFUSALS.find(([status, code]) => isBackendStatus(error, status, code));
  return known ? known[2] : throwRouteError(error);
}

export const loader = async (args: LoaderFunctionArgs) => {
  const { request } = args;
  const { accessToken, userId } = await personOf(args);
  const signIn = aiSignInCookie.read(request);
  const nothing = { appName: null, email: null, sharedNames: [], sharesDetails: false, mark: "" };
  if (!signIn) {
    return data({ ...nothing, outcome: "ended" as const }, { headers: NO_STORE });
  }
  const [email, access] = await Promise.all([
    readAccountEmail(accessToken, request.signal),
    backendFetch("/ai-data-access", {
      accessToken,
      signal: request.signal,
      schema: AiDataAccessResponse,
    }).catch(throwRouteError),
  ]);
  return data(
    {
      outcome: access.dataSets.length > 0 ? ("ready" as const) : ("needsData" as const),
      appName: appHost(signIn.clientId),
      email,
      sharedNames: access.dataSets.map((set) => AI_DATA_SET_NAME[set]),
      sharesDetails: access.showPersonalDetails,
      mark: markOf(signIn, userId),
    },
    { headers: NO_STORE },
  );
};

export const action = async (args: ActionFunctionArgs) => {
  const { request } = args;
  const { accessToken, userId } = await personOf(args);
  const signIn = aiSignInCookie.read(request);
  const form = await request.formData();
  const forgotten = { ...NO_STORE, "Set-Cookie": aiSignInCookie.clear(request) };
  if (!signIn || form.get(SIGN_IN_MARK_FIELD) !== markOf(signIn, userId)) {
    return data({ outcome: "ended" as const }, { headers: NO_STORE });
  }
  if (form.get(SIGN_IN_ANSWER_FIELD) !== "approve") {
    return data({ outcome: "cancelled" as const }, { headers: forgotten });
  }
  let approved: ApproveMcpSignInResponse;
  try {
    approved = await backendFetch("/mcp-connections/sign-in", {
      accessToken,
      method: "POST",
      body: signIn,
      schema: ApproveMcpSignInResponse,
      timeoutMs: APPROVE_TIMEOUT_MS,
    });
  } catch (error) {
    const outcome = outcomeFor(error);
    return data({ outcome }, { headers: outcome === "ended" ? forgotten : NO_STORE });
  }
  return redirect(approved.redirectUrl, { headers: forgotten });
};

export default function ApproveSignInRoute() {
  const loaded = useLoaderData<typeof loader>();
  const acted = useActionData<typeof action>();
  const navigation = useNavigation();
  const sent = navigation.formData?.get(SIGN_IN_ANSWER_FIELD);
  return (
    <ApproveSignIn
      {...loaded}
      canAnswer={useHydrated()}
      outcome={acted?.outcome ?? loaded.outcome}
      sending={sent === "approve" || sent === "cancel" ? sent : null}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
