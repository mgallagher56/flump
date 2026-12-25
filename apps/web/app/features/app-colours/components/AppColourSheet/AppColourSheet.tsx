import { isOwnColour } from "@flump/api-contract";
import type { AppColour } from "@flump/api-contract";
import { COLOUR_SHEET_VERSION } from "@flump/tokens/colour-sheet-version";
import type { FC } from "react";
import { useRootData } from "~/hooks/useRootData";

interface AppColourSheetProps {
  /** The colour the page shows. Left out, the named colours load, for the choice of one. */
  colour?: AppColour;
}

/** Loads the app's colours, once however many ask. Drawn only where a colour, or the choice, shows. */
export const AppColourSheet: FC<AppColourSheetProps> = ({ colour }) => {
  const named = useRootData()?.appColoursHref;
  // A person's own colour has a sheet of its own (`routes/app-colour.$colour.ts`).
  const href = isOwnColour(colour)
    ? `/app-colour/${colour.slice(1)}?v=${COLOUR_SHEET_VERSION}`
    : named;
  return href ? <link href={href} precedence="app-colours" rel="stylesheet" /> : null;
};
