import { ApproveMcpSignInRequest } from "@flump/api-contract";
import { COOKIES } from "@flump/product";
import { data } from "react-router";
import { linkTokenCookie } from "~/utils/linkTokenCookie.server";

export function assertAiSignInOn(env: Record<string, string | undefined> = process.env): void {
  if (env.AI_APP_SIGN_IN?.trim().toLowerCase() !== "true") {
    throw data(null, { status: 404 });
  }
}

function parse(value: unknown): ApproveMcpSignInRequest | null {
  const [externalAuthId, clientId, ...rest] = typeof value === "string" ? value.split(".") : [];
  const signIn = ApproveMcpSignInRequest.safeParse({
    externalAuthId,
    clientId: clientId && Buffer.from(clientId, "base64url").toString("utf8"),
  });
  return signIn.success && rest.length === 0 ? signIn.data : null;
}

const cookie = linkTokenCookie({
  name: COOKIES.appSignIn,
  path: "/connect-app",
  token: { safeParse: (value) => ({ success: parse(value) !== null }) },
});

export const aiSignInCookie = {
  set: ({ externalAuthId, clientId }: ApproveMcpSignInRequest, request: Request): string =>
    cookie.set(`${externalAuthId}.${Buffer.from(clientId).toString("base64url")}`, request),
  clear: cookie.clear,
  read: (request: Request): ApproveMcpSignInRequest | null => parse(cookie.read(request)),
};
