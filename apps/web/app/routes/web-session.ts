import type { ActionFunctionArgs } from "react-router";
import { data, redirectDocument } from "react-router";
import { endWorkOsSession } from "~/features/auto-sign-out/endWorkOsSession.server";
import { signInEndFrom } from "~/features/auto-sign-out/signInLimits";
import type { SignInEnd } from "~/features/auto-sign-out/signInLimits";
import {
  openTabCookie,
  readWebSignIn,
  writeWebSignIn,
  leftOf,
} from "~/features/auto-sign-out/webSignIn.server";
import { returnPathOr, signInPathFor } from "~/features/sign-in/signIn";
import { isOwnSignInOn } from "~/features/sign-in/signInSwitch.server";
import {
  appendSessionClearCookies,
  recordRefreshedCookies,
} from "~/security/session-cookies.server";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { getAuthSession, refreshAuthSession } from "~/utils/auth.server";

const NO_STORE = { "Cache-Control": "no-store" };

const signInPage = (returnTo: string, why: SignInEnd | null = null) =>
  isOwnSignInOn(process.env) ? signInPathFor(returnTo, why) : "/login";

export const action = async (args: ActionFunctionArgs) => {
  const { request } = args;
  const form = await request.formData();
  const intent = form.get("intent");
  const session = await getAuthSession(args, { ensureSignedIn: false });
  const returnTo = returnPathOr(form.get("returnTo"));

  if (intent === "end") {
    if (session.webSignIn?.isKept) {
      return data({ to: null }, { headers: NO_STORE });
    }
    const why = signInEndFrom(form.get("why"));
    const record = session.webSignIn ? await readWebSignIn(request) : null;
    const left = record && why && leftOf(record, why);
    if (left) {
      return data({ to: null, left }, { headers: NO_STORE });
    }
    if (session.accessToken) {
      await endWorkOsSession(session.accessToken);
    }
    return data(
      { to: signInPage(returnTo, why) },
      { headers: appendSessionClearCookies(new Headers(NO_STORE), request) },
    );
  }

  const signIn = await readWebSignIn(request);
  if (!session.accessToken || !signIn) {
    return data(
      { to: signInPage(returnTo, session.ended?.why) },
      { status: 401, headers: NO_STORE },
    );
  }

  if (intent === "used") {
    if (!signIn.isKept) {
      const used = await writeWebSignIn(request, { ...signIn, usedAt: Date.now() });
      recordRefreshedCookies(args.context, { "Set-Cookie": used });
    }
    return data({ to: null }, { headers: NO_STORE });
  }

  if (intent === "keep") {
    const isKept = form.get("isKept") === "true";
    const changed = await writeWebSignIn(request, { ...signIn, usedAt: Date.now(), isKept });
    recordRefreshedCookies(args.context, { "Set-Cookie": changed });
    recordRefreshedCookies(args.context, { "Set-Cookie": openTabCookie(request) });
    await refreshAuthSession(args, session);
    return data({ isKept }, { headers: NO_STORE });
  }

  if (intent === "everywhere") {
    try {
      await backendFetch("/session/sign-out-everywhere", {
        accessToken: session.accessToken,
        method: "POST",
        schema: null,
        allowEmpty: true,
        signal: request.signal,
      });
    } catch (error) {
      if (error instanceof BackendError) {
        return data({ isFailed: true }, { status: 503, headers: NO_STORE });
      }
      throw error;
    }
    return redirectDocument(signInPage("/app"), {
      headers: appendSessionClearCookies(new Headers(NO_STORE), request),
    });
  }

  return data(null, { status: 400, headers: NO_STORE });
};
