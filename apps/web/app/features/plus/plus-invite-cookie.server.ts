import { PlusInvitationToken } from "@flump/api-contract";
import { COOKIES } from "@flump/product";
import { linkTokenCookie } from "~/utils/linkTokenCookie.server";

/**
 * The token of a link to somebody's plan for two, between opening `/plus/join/<token>` and accepting
 * on `/plus/join`.
 */
export const plusInviteCookie = linkTokenCookie({
  name: COOKIES.plusInvite,
  path: "/plus",
  token: PlusInvitationToken,
});
