import { ViewAccessToken } from "@flump/api-contract";
import { linkTokenCookie } from "~/utils/linkTokenCookie.server";

/**
 * The token of a view-only link, between opening `/view/join/<token>` and pressing the button on
 * `/view/join`. Sent to that page alone.
 */
export const viewInviteCookie = linkTokenCookie({
  name: "flump_view_invite",
  path: "/view/join",
  token: ViewAccessToken,
});
