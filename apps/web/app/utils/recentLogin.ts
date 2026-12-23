import { RECENT_LOGIN } from "@flump/copy/conflict";

/**
 * The backend refuses delete, reset and starting to share with a household unless the person signed
 * in within the last 15 minutes (403, `error: "recent_login_required"`). Same words as the backend's message (keep the two in step).
 */
export const RECENT_LOGIN_MESSAGE = RECENT_LOGIN;
