/** The links that open the app: `flump://page/budget`. WorkOS lists the sign-in one. */
export const scheme = "flump";

/**
 * The app's id in both stores (owner, 24 December 2026). Neither store lets it change once the app
 * is listed: a different id is a different app, with no way for people to update to it.
 */
export const appId = "io.flump.app";

/** The app's name in Expo's build service. */
export const slug = "flump";

/** The host name phone page views are filed under. A label, not an address. */
export const analyticsHostname = "phone-app.flump.io";

/** Marks, in the app's own preferences, that this install has been opened. A new name signs people out. */
export const installMarker = "flump.installed";
