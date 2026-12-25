import { resolveAppColour } from "@flump/api-contract";
import type { ReactNode } from "react";
import { ColouredTheme } from "../theme/ThemeProvider/ThemeProvider";
import { useProfile } from "./profile";

/**
 * Draws the app in the colour the person picked while they have Flump Plus (web's `data-colour`),
 * from the one cached profile answer. Nobody signed in, or Plus ended: mint. Nothing about it is
 * kept on the phone by itself, so signed out, and until the profile is read, the app is mint.
 */
export function AppColourProvider({ children }: { children: ReactNode }) {
  // Reads the cache only: the screens that need the profile ask for it, and this follows.
  const profile = useProfile({ enabled: false }).data;
  const colour = profile?.plusLook ? resolveAppColour(profile.appColour) : null;
  return <ColouredTheme colour={colour}>{children}</ColouredTheme>;
}
