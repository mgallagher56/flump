/**
 * The headers the apps send each other, read as `HEADERS.clientIp`. The apps are not all updated at
 * the same moment, so a new name needs both ends to accept the old one for a while.
 */

/** Set by our own pages' scripts, so another site's form cannot call the web app's `/api`. */
export const webRequest = "X-Flump-Request";
/** The visitor's address, from the web server to the backend. */
export const clientIp = "x-flump-client-ip";
export const clientIpSignature = "x-flump-client-ip-sig";
/** Which version of the phone app is asking. */
export const client = "X-Flump-Client";
