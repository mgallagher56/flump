import { HouseholdInvitationToken } from "@flump/api-contract";
import { COOKIES } from "@flump/product";
import { linkTokenCookie } from "~/utils/linkTokenCookie.server";

/**
 * The household invitation token between opening `/household/join/<token>` and accepting on
 * `/household/join`.
 */
export const householdInviteCookie = linkTokenCookie({
  name: COOKIES.householdInvite,
  path: "/household",
  token: HouseholdInvitationToken,
});
