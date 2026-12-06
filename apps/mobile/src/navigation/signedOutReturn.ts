import { router, useNavigation } from "expo-router";
import { useCallback } from "react";

/** The `(signed-out)` group's own place in the root stack, as far as leaving it needs. */
interface GroupNavigation {
  canGoBack(): boolean;
  goBack(): void;
}

interface ScreenNavigation extends GroupNavigation {
  getParent(): GroupNavigation | undefined;
}

/**
 * Leaves the signed-out calculators group (E12 S17) for the sign-in screen beneath it by popping the
 * whole group off the root stack, as Android's Back does from the list, so a pending `flump://` link
 * that sign-in was showing over stays where it was. Opened cold at `/tools`, with nothing beneath,
 * it replaces the group with sign-in (`/`).
 */
function leaveSignedOutGroup(group: GroupNavigation): void {
  if (group.canGoBack()) {
    group.goBack();
  } else {
    router.replace("/");
  }
}

/**
 * "Go to sign in" and the header's Back from the first screen. `level` says where the caller sits:
 * the group's `_layout` holds the group's navigation itself; a screen inside reaches it as its parent.
 */
export function useReturnToSignIn(level: "layout" | "screen"): () => void {
  const navigation = useNavigation<ScreenNavigation>();
  return useCallback(() => {
    const group = level === "layout" ? navigation : navigation.getParent();
    leaveSignedOutGroup(group ?? navigation);
  }, [level, navigation]);
}
