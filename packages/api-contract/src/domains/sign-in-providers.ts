// Apart from sign-in.ts so a page that only names the companies does not load the schemas.

/**
 * The companies someone may sign in with, in the order shown, and WorkOS's name for each. One works
 * only while it is switched on in WorkOS.
 */
export const SIGN_IN_PROVIDERS = {
  google: "GoogleOAuth",
  microsoft: "MicrosoftOAuth",
  apple: "AppleOAuth",
} as const;
export type SignInProvider = keyof typeof SIGN_IN_PROVIDERS;
export const SIGN_IN_PROVIDER_NAMES = [
  "google",
  "microsoft",
  "apple",
] as const satisfies ReadonlyArray<SignInProvider>;
