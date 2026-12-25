/** The app's colour (Flump Plus): the choice in Settings and the tag by the logo, on web and phone. */
import { APP_COLOUR_KEYS } from "@flump/api-contract";
import type { AppColourKey } from "@flump/api-contract";

/** Mint is the app's own colour, saved as none. */
export type AppColourChoice = "mint" | AppColourKey;

/** In the order the choice lists them. */
export const APP_COLOUR_CHOICES: ReadonlyArray<AppColourChoice> = ["mint", ...APP_COLOUR_KEYS];

export const APP_COLOUR_NAMES: Readonly<Record<AppColourChoice, string>> = {
  mint: "Mint",
  sky: "Sky",
  violet: "Violet",
  rose: "Rose",
  honey: "Honey",
  stone: "Stone",
};

export const APP_COLOUR = {
  title: "Colour",
  legend: "Choose the colour of your Flump",
  note: "Charts keep their own colours, so each kind of account looks the same everywhere.",
  /** The tag by the logo. */
  plusTag: "Plus",
} as const;
