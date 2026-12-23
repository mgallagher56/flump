import { HouseholdInvitationToken } from "@flump/api-contract";
import { linkTokenCookie } from "~/utils/linkTokenCookie.server";

/**
 * The household invitation token between opening `/household/join/<token>` and accepting on
 * `/household/join`.
 */
export const householdInviteCookie = linkTokenCookie({
  name: "flump_household_invite",
  path: "/household",
  token: HouseholdInvitationToken,
});
