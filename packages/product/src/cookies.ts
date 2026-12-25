/**
 * The cookies the two websites set, read as `COOKIES.signIn`. The cookies page
 * lists the ones people can be given, and docs/system/value-map.yaml all of them. They are in
 * people's browsers: a new name signs them out.
 */

/** Scripts read it to know a session may exist. */
export const sessionPresence = "flump_has_session";
export const signIn = "flump_sign_in";
export const signInDevice = "flump_sign_in_device";
export const signInAgain = "flump_sign_in_again";
/** Test runs only. */
export const devSession = "flump_dev_session";
export const householdInvite = "flump_household_invite";
export const plusInvite = "flump_plus_invite";
export const splitLink = "flump_split_link";
/** An AI app's sign-in, waiting for the person's answer. */
export const appSignIn = "flump_app_sign_in";
/** The token of a view-only link that was opened. */
export const viewInvite = "flump_view_invite";
/** The token of an invitation to a business that was opened. */
export const businessInvite = "flump_business_invite";
export const example = "flump_example";
/** Set by the website: the advert somebody came from, once they accept, or `no` (`adverts.ts`). */
export const advert = "flump_advert";
/** Which sign-in this browser is in, and when it was last used. The website's limits read it. */
export const webSignIn = "flump_web_sign_in";
/** There while a tab is open, and for a minute after the last one closes. */
export const openTab = "flump_open";
