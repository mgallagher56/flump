import { BusinessInvitationToken } from "@flump/api-contract";
import { COOKIES } from "@flump/product";
import { linkTokenCookie } from "~/utils/linkTokenCookie.server";

export const businessInviteCookie = linkTokenCookie({
  name: COOKIES.businessInvite,
  path: "/business",
  token: BusinessInvitationToken,
});
