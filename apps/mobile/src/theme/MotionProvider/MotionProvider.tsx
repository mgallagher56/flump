import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, AppState } from "react-native";
import { memoryMotionPreferenceStore } from "../../device/motionPreference";
import type { MotionPreferenceStore } from "../../device/motionPreference";

/**
 * The person's lasting "Reduce motion" choice, the one way to change it, and the phone's state
 * beside it. `system` and `active` are undefined outside a provider, where each hook reads them.
 */
interface MotionContextValue {
  readonly chosen: boolean;
  setChosen: (reduce: boolean) => void;
  readonly system?: boolean;
  readonly active?: boolean;
}

/**
 * Outside a provider (a component test, a gallery panel) the choice is off and cannot change, so
 * the orbs follow the phone alone. The app mounts `MotionProvider` once, in `app/_layout.tsx`.
 */
const MotionContext = createContext<MotionContextValue>({ chosen: false, setChosen: () => {} });

export interface MotionProviderProps {
  children: ReactNode;
  /** Where the choice is kept: the secure store in the app. Left out, it lives in memory, off. */
  store?: MotionPreferenceStore;
  /**
   * Treat the phone as asking for reduced motion, whatever it says: set in an e2e build
   * (`isFixtureBuild`). Drifting orbs keep the screen from ever settling, and Maestro waits for it
   * to settle after every swipe and tap, so long pages' scrolls timed out on the iPhone simulator,
   * which has no runner switch for Reduce Motion (Android's runner zeroes the animation scales).
   */
  forceReduced?: boolean;
}

/**
 * Holds the lasting "Reduce motion" choice (app redesign A9, G6; web's `useMotionPreference`),
 * read synchronously from the store so the first frame knows it. Settings' Motion card and the
 * header's Pause motion button write the same choice, as on web. It also holds the one
 * subscription to the phone's Reduce Motion setting and to the app's state, so a new screen's
 * header knows both at once instead of starting still and asking again.
 */
export function MotionProvider({ children, store, forceReduced = false }: MotionProviderProps) {
  const [choices] = useState(() => store ?? memoryMotionPreferenceStore());
  const [chosen, setStored] = useState(() => choices.read());
  // Writes go one after another, so two quick taps are stored in the order they were made.
  const writes = useRef<Promise<void>>(Promise.resolve());
  const setChosen = useCallback(
    (reduce: boolean) => {
      setStored(reduce);
      writes.current = writes.current.then(() => choices.write(reduce));
    },
    [choices],
  );
  const phoneReduced = useSystemReducedMotion(!forceReduced);
  const system = forceReduced || phoneReduced;
  const active = useAppActive(true);
  const value = useMemo(
    () => ({ chosen, setChosen, system, active }),
    [chosen, setChosen, system, active],
  );
  return <MotionContext.Provider value={value}>{children}</MotionContext.Provider>;
}

/**
 * The phone's Reduce Motion setting, live. True until the phone answers, so nothing starts to move
 * before the app knows it may (as web's first render is still). Subscribes only when `enabled`.
 */
function useSystemReducedMotion(enabled: boolean): boolean {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    if (!enabled) {
      return;
    }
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
  }, [enabled]);
  return reduced;
}

/**
 * Whether the app is on screen: false while it is in the background or the app switcher.
 * Subscribes only when `enabled`.
 */
function useAppActive(enabled: boolean): boolean {
  const [active, setActive] = useState(() => AppState.currentState === "active");
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const subscription = AppState.addEventListener("change", (state) =>
      setActive(state === "active"),
    );
    return () => subscription.remove();
  }, [enabled]);
  return active;
}

export interface MotionPreference {
  readonly chosen: boolean;
  setChosen: (reduce: boolean) => void;
  /** The phone asks for reduced motion. It wins: the choice cannot undo it. */
  readonly system: boolean;
}

/** The provider's state, or each piece read here when there is no provider. */
function useMotionState(): Required<MotionContextValue> {
  const context = useContext(MotionContext);
  const ownSystem = useSystemReducedMotion(context.system === undefined);
  const ownActive = useAppActive(context.active === undefined);
  return {
    chosen: context.chosen,
    setChosen: context.setChosen,
    system: context.system ?? ownSystem,
    active: context.active ?? ownActive,
  };
}

/** The motion choice with the phone's setting beside it, for the Motion card and Pause motion. */
export function useMotionPreference(): MotionPreference {
  const { system, chosen, setChosen } = useMotionState();
  return { system, chosen, setChosen };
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
  const { system, chosen, active } = useMotionState();
  if (system || chosen) {
    return "still";
  }
  return active ? "running" : "paused";
}
