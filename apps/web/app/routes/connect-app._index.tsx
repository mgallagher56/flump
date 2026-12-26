import { ApproveMcpSignInRequest } from "@flump/api-contract";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { redirect } from "react-router";
import {
  aiSignInCookie,
  assertAiSignInOn,
} from "~/features/ai-connections/ai-sign-in-cookie.server";
import { APPROVE_SIGN_IN_PATH } from "~/features/sign-in/returnPaths";

export const meta: MetaFunction = () => [{ title: "Flump" }];

export const loader = ({ request, url }: LoaderFunctionArgs) => {
  assertAiSignInOn();
  const signIn = ApproveMcpSignInRequest.safeParse({
    externalAuthId: url.searchParams.get("external_auth_id"),
    clientId: url.searchParams.get("client_id"),
  });
  return redirect(APPROVE_SIGN_IN_PATH, {
    headers: {
      "Set-Cookie": signIn.success
        ? aiSignInCookie.set(signIn.data, request)
        : aiSignInCookie.clear(request),
      "Cache-Control": "no-store",
    },
  });
};

export default function ConnectAppRoute() {
  return null;
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
