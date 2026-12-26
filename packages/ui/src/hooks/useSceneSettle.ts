import { useRef, useState } from "react";
import { useHydratingRender } from "./useHydratingRender";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

const settledScenes = new Set<string>();

export const isSceneSettled = (key: string): boolean => settledScenes.has(key);
export const markSceneSettled = (key: string): void => void settledScenes.add(key);
export const clearSceneSettled = (): void => settledScenes.clear();

/**
 * E17 Demo 7: Scene settling once on first view.
 * Returns true only the first time a scene is viewed since the page was loaded (kept in memory).
 * Under `prefers-reduced-motion` or on subsequent views, returns false so the scene stays still.
 * On a server-rendered page the still scene is already painted, so the first view after hydration
 * stays still and is recorded as seen; the settle plays only when the scene mounts on the client.
 */
/** `enabled` false (a caller that fixes the settle itself) never claims or marks the scene. */
export function useSceneSettle(sceneKey: string = "default", enabled = true): boolean {
  const reducedMotion = usePrefersReducedMotion();
  const [shouldSettle, setShouldSettle] = useState(false);
  // The scene this instance claimed the settle for. A ref survives StrictMode's second effect run,
  // so the instance that marked the scene settled keeps playing it instead of seeing its own mark.
  const claimed = useRef<string | null>(null);
  // Read once: a hydrating first render keeps the server-painted still scene instead of replaying.
  const hydrating = useHydratingRender();
  const hydratedFromServer = useRef(hydrating);

  // A layout effect, so the settle starts before the first paint (no still frame, then a replay).
  useIsomorphicLayoutEffect(() => {
    if (!enabled) {
      setShouldSettle(false);
      return;
    }

    if (hydratedFromServer.current) {
      hydratedFromServer.current = false;
      markSceneSettled(sceneKey);
      setShouldSettle(false);
      return;
    }

    if (reducedMotion) {
      setShouldSettle(false);
      return;
    }

    if (claimed.current === sceneKey) {
      setShouldSettle(true);
      return;
    }

    if (!isSceneSettled(sceneKey)) {
      markSceneSettled(sceneKey);
      claimed.current = sceneKey;
      setShouldSettle(true);
    } else {
      setShouldSettle(false);
    }
  }, [sceneKey, reducedMotion, enabled]);

  return shouldSettle;
}
