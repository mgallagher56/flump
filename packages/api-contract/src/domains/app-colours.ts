/**
 * The colours a person on Flump Plus can pick for the app (owner, 25 Dec 2026), saved on the profile
 * as `appColour`. Null is mint, the app's own colour, so mint is not a key. The values live in
 * `@flump/tokens/app-colours`, under the same names.
 */
export const APP_COLOUR_KEYS = ["sky", "cobalt", "violet", "orchid", "rose"] as const;

export type AppColourKey = (typeof APP_COLOUR_KEYS)[number];

/**
 * A colour of the person's own, as "#rrggbb" in lower case. It is written into a stylesheet's
 * selector and address, so nothing else may ever pass.
 */
export type OwnColour = `#${string}`;
export const isOwnColour = (value: unknown): value is OwnColour =>
  typeof value === "string" && /^#[0-9a-f]{6}$/.test(value);

export type AppColour = AppColourKey | OwnColour;

/** The saved colour, or null for mint: one this app does not know reads as mint. */
export function resolveAppColour(saved: string | null | undefined): AppColour | null {
  if (isOwnColour(saved)) {
    return saved;
  }
  return APP_COLOUR_KEYS.find((key) => key === saved) ?? null;
}
