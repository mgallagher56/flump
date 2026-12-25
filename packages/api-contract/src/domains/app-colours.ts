/**
 * The colours a person on Flump Plus can pick for the app (owner, 25 Dec 2026), saved on the profile
 * as `appColour`. Null is mint, the app's own colour, so mint is not a key. The values live in
 * `@flump/tokens/app-colours`, under the same names.
 */
export const APP_COLOUR_KEYS = ["sky", "violet", "rose", "honey", "stone"] as const;

export type AppColourKey = (typeof APP_COLOUR_KEYS)[number];

/** The saved colour, or null for mint: a key this app does not know reads as mint. */
export function resolveAppColour(saved: string | null | undefined): AppColourKey | null {
  return APP_COLOUR_KEYS.find((key) => key === saved) ?? null;
}
