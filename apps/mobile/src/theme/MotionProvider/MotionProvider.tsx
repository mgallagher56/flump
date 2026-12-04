import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, AppState } from "react-native";
import { memoryMotionPreferenceStore } from "../../device/motionPreference";
import type { MotionPreferenceStore } from "../../device/motionPreference";

/** The person's lasting "Reduce motion" choice and the one way to change it. */
export interface MotionChoice {
  readonly chosen: boolean;
  setChosen: (reduce: boolean) => void;
}

/**
 * Outside a provider (a component test, a gallery panel) the choice is off and cannot change, so
 * the orbs follow the phone alone. The app mounts `MotionProvider` once, in `app/_layout.tsx`.
 */
const MotionChoiceContext = createContext<MotionChoice>({ chosen: false, setChosen: () => {} });

export interface MotionProviderProps {
  children: ReactNode;
  /** Where the choice is kept: the secure store in the app. Left out, it lives in memory, off. */
  store?: MotionPreferenceStore;
}

/**
 * Holds the lasting "Reduce motion" choice (app redesign A9, G6; web's `useMotionPreference`),
 * read synchronously from the store so the first frame knows it. Settings' Motion card and the
 * header's Pause motion button write the same choice, as on web.
 */
export function MotionProvider({ children, store }: MotionProviderProps) {
  const [choices] = useState(() => store ?? memoryMotionPreferenceStore());
  const [chosen, setStored] = useState(() => choices.read());
  const setChosen = useCallback(
    (reduce: boolean) => {
      setStored(reduce);
      void choices.write(reduce);
    },
    [choices],
  );
  const value = useMemo(() => ({ chosen, setChosen }), [chosen, setChosen]);
  return <MotionChoiceContext.Provider value={value}>{children}</MotionChoiceContext.Provider>;
}

/**
 * The phone's Reduce Motion setting, live. True until the phone answers, so nothing starts to move
 * before the app knows it may (as web's first render is still).
 */
export function useSystemReducedMotion(): boolean {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => {
        if (live) {
          setReduced(on);
        }
      })
      .catch(() => {
        // Unknown: stay still, the safe side.
      });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (on) =>
      setReduced(on),
    );
    return () => {
      live = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

/** Whether the app is on screen: false while it is in the background or the app switcher. */
export function useAppActive(): boolean {
  const [active, setActive] = useState(() => AppState.currentState === "active");
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) =>
      setActive(state === "active"),
    );
    return () => subscription.remove();
  }, []);
  return active;
}

export interface MotionPreference extends MotionChoice {
  /** The phone asks for reduced motion. It wins: the choice cannot undo it. */
  readonly system: boolean;
}

/** The motion choice with the phone's setting beside it, for the Motion card and Pause motion. */
export function useMotionPreference(): MotionPreference {
  const choice = useContext(MotionChoiceContext);
  const system = useSystemReducedMotion();
  return { system, chosen: choice.chosen, setChosen: choice.setChosen };
}

/** The orbs' three states (web's `OrbMotionState`): drifting, holding their place, or at rest. */
export type AmbientMotionState = "running" | "paused" | "still";

/**
 * Whether ambient motion (the orbs' slow drift, `durations.drift`; STYLE-GUIDE 11.1, UX-GUIDELINES
 * AT1) may run, as web's `useAmbientMotion`: `still` while the phone asks for reduced motion or the
 * person chose Reduce motion (the orbs go back to rest), `paused` while the app is in the background
 * (they hold their place), otherwise `running`. The header's orbs are always on screen while their
 * page is, so there is no off-screen case.
 */
export function useAmbientMotion(): AmbientMotionState {
  const { system, chosen } = useMotionPreference();
  const active = useAppActive();
  if (system || chosen) {
    return "still";
  }
  return active ? "running" : "paused";
}
