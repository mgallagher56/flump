import type { FC } from "react";
import { useRootData } from "~/hooks/useRootData";

/** Loads the app's colours, once however many ask. Drawn only where a colour, or the choice, shows. */
export const AppColourSheet: FC = () => {
  const href = useRootData()?.appColoursHref;
  return href ? <link href={href} precedence="app-colours" rel="stylesheet" /> : null;
};
