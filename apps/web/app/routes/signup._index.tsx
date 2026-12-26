import { advertNamed } from "@flump/business-details/adverts";
import { ADVERT_PARAM } from "@flump/product/adverts";
import { configure, getSignUpUrl } from "@workos-inc/authkit-react-router";
import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { PLUS_ORDER_PATH } from "~/features/plus/plusCopy";
import { withAdvert } from "~/features/sign-in/advertReturn";
import { isOwnSignInOn, toSignIn } from "~/features/sign-in/signInSwitch.server";
import { isSplitReturnPath } from "~/features/split-costs/splitCosts";

export const loader = async ({ request, url: reqUrl }: LoaderFunctionArgs) => {
  // `url` is the page's location: a client navigation's `/signup.data` read is `/signup` here.
  // Route matching is case-insensitive, so /signUp (the legacy marketing casing) lands here.
  // Canonical casing is /signup; send every other casing there so old links keep working.
  if (reqUrl.pathname !== "/signup") {
    return redirect(`/signup${reqUrl.search}`, 301);
  }
  // Someone who came from a shared group goes back to it (never an open redirect).
  const requested = reqUrl.searchParams.get("returnTo");
  const fromGroup = isSplitReturnPath(requested);
  const home = fromGroup ? requested : "/app";
  // The pricing page's "Get Flump Plus" goes on to the order form (owner, 25 December 2026).
  const goingTo = reqUrl.searchParams.get("plan") === "plus" ? PLUS_ORDER_PATH : home;
  // One of our adverts brought them: its name goes along to the terms page, which saves it.
  const returnTo = fromGroup
    ? goingTo
    : withAdvert(goingTo, advertNamed(reqUrl.searchParams.get(ADVERT_PARAM)));
  // A code makes the account too, so there is one page for both.
  if (isOwnSignInOn(process.env)) {
    return toSignIn(returnTo);
  }
  if (
    process.env.NODE_ENV === "development" &&
    (reqUrl.hostname === "localhost" || reqUrl.hostname === "127.0.0.1")
  ) {
    configure((key: string) => {
      if (key === "WORKOS_REDIRECT_URI") {
        return `${reqUrl.origin}/callback`;
      }
      return process.env[key];
    });
  }
  const { url, headers } = await getSignUpUrl(returnTo, request);
  return redirect(url, { headers });
};

export default function SignUpIndex() {
  return null;
}
