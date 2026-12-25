/** The app's colour (Flump Plus): the choice in Settings, on web and phone. */
import { APP_COLOUR_KEYS } from "@flump/api-contract";
import type { AppColourKey } from "@flump/api-contract";

/** Mint is the app's own colour, saved as none. */
export type AppColourChoice = "mint" | AppColourKey | "own";

/** In the order the choice lists them. */
export const APP_COLOUR_CHOICES: ReadonlyArray<AppColourChoice> = [
  "mint",
  ...APP_COLOUR_KEYS,
  "own",
];

export const APP_COLOUR_NAMES: Readonly<Record<AppColourChoice, string>> = {
  mint: "Mint",
  sky: "Sky",
  cobalt: "Cobalt",
  violet: "Violet",
  orchid: "Orchid",
  rose: "Rose",
  own: "Your own",
};

export const APP_COLOUR = {
  title: "Colour",
  legend: "Choose the colour of your Flump",
  note: "Charts keep their own colours, so each kind of account looks the same everywhere.",
  wheelFailed: "We could not open the colour wheel. Nothing has changed.",
  tryAgain: "Try again",
} as const;
