import { AdvertReportResponse, AdvertResponse } from "@flump/api-contract";
import type { SaveAdvertRequest } from "@flump/api-contract";
import { SITE_ORIGINS } from "@flump/business-details";
import { advertChoice, advertCookie } from "@flump/business-details/adverts";
import { ADVERT_REFUSED } from "@flump/product/adverts";
import { data } from "react-router";
import { advertIn } from "~/features/sign-in/advertReturn";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError, isTermsNotAccepted } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { SIGN_UP_ADVERT_INTENT } from "./signUpAdvert";
import type { SignUpAdvertActionData } from "./signUpAdvert";

const SITE = new URL(SITE_ORIGINS.marketing).hostname;

/** The browser asks sites not to track, with Global Privacy Control or Do Not Track. */
const asksNotToTrack = (headers: Headers) =>
  headers.get("Sec-GPC") === "1" || headers.get("DNT") === "1";

/** What to save: the accepted name in the cookie, else the one in the links; nothing after a no. */
function advertToSave(request: Request, next: string): SaveAdvertRequest | null {
  if (asksNotToTrack(request.headers)) {
    return null;
  }
  const choice = advertChoice(request.headers.get("Cookie") ?? "");
  if (choice === ADVERT_REFUSED) {
    return null;
  }
  const advert = choice ?? advertIn(next);
  return advert === null ? null : { advert, accepted: choice !== null };
}

/**
 * Right after somebody first agrees to the terms: saves the advert that brought them, and answers
 * the `Set-Cookie` that ends the website's cookie, which has then done its work. The backend saves
 * nothing for an account that was there before. Never throws: a missing name must not hold the
 * person up.
 */
export async function saveAdvertAtSignUp(
  accessToken: string,
  request: Request,
  next: string,
): Promise<string | null> {
  const body = advertToSave(request, next);
  if (body === null) {
    return null;
  }
  const saved = await backendFetch("/advert", {
    accessToken,
    method: "PUT",
    body,
    schema: AdvertResponse,
    signal: request.signal,
  }).catch((): null => null);
  if (!body.accepted || saved === null) {
    return null;
  }
  const { hostname, protocol } = new URL(request.url);
  return advertCookie("", 0, { hostname, protocol, site: SITE });
}

/** GET /advert: the saved advert's name. Any failure gives null, so Settings shows nothing of it. */
export const readSignUpAdvert = (
  accessToken: string,
  signal?: AbortSignal,
): Promise<string | null> =>
  backendFetch("/advert", { accessToken, signal, schema: AdvertResponse }).then(
    ({ advert }) => advert,
    (): null => null,
  );

/** GET /beta/admin/adverts, for an admin. Null when it cannot be read. */
export const readAdvertReport = (
  accessToken: string,
  signal?: AbortSignal,
): Promise<AdvertReportResponse["adverts"] | null> =>
  backendFetch("/beta/admin/adverts", { accessToken, signal, schema: AdvertReportResponse }).then(
    ({ adverts }) => adverts,
    (): null => null,
  );

/** Settings action handler for `SIGN_UP_ADVERT_INTENT`. */
export async function signUpAdvertAction(accessToken: string) {
  try {
    await backendFetch("/advert", { accessToken, method: "DELETE", schema: AdvertResponse });
    return data<SignUpAdvertActionData>({ intent: SIGN_UP_ADVERT_INTENT, ok: true });
  } catch (error) {
    if (!(error instanceof BackendError) || isTermsNotAccepted(error)) {
      throwRouteError(error);
    }
    return data<SignUpAdvertActionData>(
      { intent: SIGN_UP_ADVERT_INTENT, ok: false },
      { status: error.status ?? 502 },
    );
  }
}
