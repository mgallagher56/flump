import { createHash } from "node:crypto";
import { BusinessDoneResponse, BusinessInvitationPreviewResponse } from "@flump/api-contract";
import { BUSINESS_JOIN } from "@flump/copy/businessPeople";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { BUSINESS_ROUTE } from "~/components/navigation/navConfig";
import { businessInviteCookie } from "~/features/business/business-invite-cookie.server";
import {
  BUSINESS_JOIN_MARK_FIELD,
  BusinessJoin,
} from "~/features/business/components/BusinessJoin/BusinessJoin";
import type { BusinessJoinOutcome } from "~/features/business/components/BusinessJoin/BusinessJoin";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { forgetRootBusiness } from "~/services/root-business.server";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";

export const meta: MetaFunction = ({ error }) => [
  { title: `${error ? "We cannot find that page" : BUSINESS_JOIN.title} | Flump` },
];

type BusinessJoinData = {
  outcome: BusinessJoinOutcome;
  invitation: BusinessInvitationPreviewResponse | null;
  linkMark: string;
};

const markOf = (token: string) =>
  createHash("sha256").update(`business-join:${token}`).digest("hex");

function outcomeFor(error: unknown): Exclude<BusinessJoinOutcome, "ready"> {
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
    throwRouteError(new BackendError("unauthorised", "/business/invitations"));
  }
  return accessToken;
}

const ended = (
  outcome: Exclude<BusinessJoinOutcome, "ready">,
  request: Request,
  forget = outcome !== "busy",
) =>
  data<BusinessJoinData>(
    { outcome, invitation: null, linkMark: "" },
    {
      headers: {
        "Cache-Control": "no-store",
        ...(forget && { "Set-Cookie": businessInviteCookie.clear(request) }),
      },
    },
  );

export const loader = async (args: LoaderFunctionArgs) => {
  const { request } = args;
  const accessToken = await signedInToken(args);
  const token = businessInviteCookie.read(request);
  if (!token) {
    return ended("unusable", request);
  }
  try {
    const invitation = await backendFetch("/business/invitations/preview", {
      accessToken,
      method: "POST",
      body: { token },
      idempotencyKey: false,
      signal: request.signal,
      schema: BusinessInvitationPreviewResponse,
    });
    return data<BusinessJoinData>(
      { outcome: "ready", invitation, linkMark: markOf(token) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return ended(outcomeFor(error), request);
  }
};

export const action = async (args: ActionFunctionArgs) => {
  const { request } = args;
  const accessToken = await signedInToken(args);
  const token = businessInviteCookie.read(request);
  const form = await request.formData();
  if (!token || form.get(BUSINESS_JOIN_MARK_FIELD) !== markOf(token)) {
    return ended("unusable", request, false);
  }
  try {
    await backendFetch("/business/invitations/accept", {
      accessToken,
      method: "POST",
      body: { token },
      idempotencyKey: false,
      schema: BusinessDoneResponse,
    });
  } catch (error) {
    return ended(outcomeFor(error), request);
  }
  forgetRootBusiness(accessToken);
  return redirect(BUSINESS_ROUTE, {
    headers: { "Set-Cookie": businessInviteCookie.clear(request), "Cache-Control": "no-store" },
  });
};

export default function BusinessJoinRoute() {
  const loaded = useLoaderData<typeof loader>();
  const acted = useActionData<typeof action>();
  const navigation = useNavigation();
  return (
    <BusinessJoin
      invitation={loaded.invitation}
      linkMark={loaded.linkMark}
      joining={navigation.formMethod !== undefined}
      outcome={acted?.outcome ?? loaded.outcome}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
