import { PRODUCT } from "@flump/product";

type Limit = "unused" | "closed" | "longest";

/** Shown a minute before the website signs somebody out. */
export const SIGN_OUT_WARNING = {
  unused: {
    title: "Are you still there?",
    body: `${PRODUCT.name} signs you out after 15 minutes without use. You have about a minute left.`,
    stay: "Stay signed in",
  },
  longest: {
    title: "You will be signed out in a minute",
    body: "This happens 12 hours after you sign in. Save what you are doing, then sign in again.",
    stay: "OK",
  },
  signOut: "Sign out",
} as const;

/** On the sign-in page, once a limit has signed somebody out. */
export const SIGNED_OUT_BECAUSE: Record<Limit, string> = {
  unused: `You were signed out because ${PRODUCT.name} was not used for 15 minutes.`,
  closed: `You were signed out because ${PRODUCT.name} was closed.`,
  longest: "You were signed out because it was 12 hours since you signed in.",
};

export const KEEP_SIGNED_IN = {
  label: "Keep me signed in on this browser",
  hint: "Only turn this on if nobody else uses this browser.",
  off: `${PRODUCT.name} signs you out after 15 minutes without use, about a minute after you close it, and after 12 hours at most.`,
  on: `${PRODUCT.name} does not sign you out when you close it or stop using it. You still need to sign in again every 14 days at most.`,
  failed: "We could not save your choice. Try again.",
} as const;

export const SIGN_OUT_EVERYWHERE = {
  words:
    "Ends your sign-in on every browser and phone, this one included. Other devices can take a few minutes.",
  button: "Sign out everywhere",
  failed: "We could not sign you out everywhere. Try again later.",
} as const;
