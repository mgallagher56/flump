import { ViewAccessToken } from "@flump/api-contract";
import { COOKIES } from "@flump/product";
import { linkTokenCookie } from "~/utils/linkTokenCookie.server";

/**
 * The token of a view-only link, between opening `/view/join/<token>` and pressing the button on
 * `/view/join`. The path is `/view` because the page is also asked for as `/view/join.data`, which a
 * browser does not count as inside `/view/join`.
 */
export const viewInviteCookie = linkTokenCookie({
  name: COOKIES.viewInvite,
  path: "/view",
  token: ViewAccessToken,
});
