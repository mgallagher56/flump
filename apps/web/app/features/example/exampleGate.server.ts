import type { MiddlewareFunction } from "react-router";
import { redirect } from "react-router";
import { getAuthSession } from "~/utils/auth.server";
import { EXAMPLE_NOTICE_PATH, isClosedInExample } from "./examplePaths";
import { chosenExample } from "./exampleSession.server";

/**
 * Somebody looking around with an example who opens a page that is only a form or a setting is told
 * it is an example, where anybody else with no account is sent to sign in.
 */
export const exampleGateMiddleware: MiddlewareFunction<Response> = async (args, next) => {
  const { request, url } = args;
  if (
    request.method === "GET" &&
    isClosedInExample(url.pathname) &&
    (await chosenExample(request)) !== null &&
    !(await getAuthSession(args, { ensureSignedIn: false })).user
  ) {
    throw redirect(EXAMPLE_NOTICE_PATH, { headers: { "Cache-Control": "no-store" } });
  }
  return next();
};
