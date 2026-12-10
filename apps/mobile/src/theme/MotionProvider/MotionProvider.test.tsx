import { act, render, renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { AccessibilityInfo, AppState } from "react-native";
import type { AppStateStatus } from "react-native";
import { memoryMotionPreferenceStore } from "../../device/motionPreference";
import type { MotionPreferenceStore } from "../../device/motionPreference";
import { MotionProvider, useAmbientMotion, useMotionPreference } from "./MotionProvider";

let systemReduced = false;
// Every hook that reads a setting subscribes on its own, so keep every listener.
let reduceMotionListeners: Array<(on: boolean) => void> = [];
let appStateListeners: Array<(state: AppStateStatus) => void> = [];
const reduceMotionChanged = (on: boolean) =>
  reduceMotionListeners.forEach((l) => {
    l(on);
  });
const appStateChanged = (state: AppStateStatus) =>
  appStateListeners.forEach((l) => {
    l(state);
  });

let removals: Array<jest.Mock> = [];
const tracked = () => {
  const remove = jest.fn();
  removals.push(remove);
  return remove;
};

beforeEach(() => {
  systemReduced = false;
  reduceMotionListeners = [];
  appStateListeners = [];
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockImplementation(() => Promise.resolve(systemReduced));
  removals = [];
  jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((event, handler) => {
    if (event === "reduceMotionChanged") {
      reduceMotionListeners.push(handler);
    }
    return { remove: tracked() };
  });
  jest.spyOn(AppState, "addEventListener").mockImplementation((_event, handler) => {
    appStateListeners.push(handler);
    return { remove: tracked() };
  });
  Object.defineProperty(AppState, "currentState", { value: "active", configurable: true });
});
afterEach(() => jest.restoreAllMocks());

async function ambient(store?: MotionPreferenceStore, forceReduced?: boolean) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MotionProvider store={store} forceReduced={forceReduced}>
      {children}
    </MotionProvider>
  );
  const hook = await renderHook(
    () => ({ state: useAmbientMotion(), pref: useMotionPreference() }),
    {
      wrapper,
    },
  );
  // Let the phone's Reduce Motion setting answer.
  await act(async () => {});
  return hook;
}

/** What each later reader of the preference saw on its frames. */
const seen: Array<boolean> = [];
function Later() {
  seen.push(useMotionPreference().system);
  return null;
}
function First() {
  useAmbientMotion();
  return null;
}
const tree = (later: boolean) => (
  <MotionProvider>
    <First />
    {later ? <Later /> : null}
  </MotionProvider>
);

/** A store whose first write (turning it on) waits until released; the order writes finish in. */
function slowFirstWriteStore() {
  const order: Array<boolean> = [];
  const releaseFirst = { current: () => {} };
  const store: MotionPreferenceStore = {
    read: () => false,
    write: (reduce) => {
      if (reduce) {
        return new Promise<void>((resolve) => {
          releaseFirst.current = () => {
            order.push(reduce);
            resolve();
          };
        });
      }
      order.push(reduce);
      return Promise.resolve();
    },
  };
  return { store, order, releaseFirst };
}

describe("ambient motion (the orbs' drift)", () => {
  it("runs with motion allowed, nothing chosen and the app on screen", async () => {
    const { result } = await ambient();
    expect(result.current.state).toBe("running");
  });

  it("is still before the phone has said whether it asks for reduced motion", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockReturnValue(new Promise(() => {}));
    const { result } = await ambient();
    expect(result.current.state).toBe("still");
  });

  it("is still under the phone's Reduce Motion, and follows it live", async () => {
    systemReduced = true;
    const { result } = await ambient();
    expect(result.current.state).toBe("still");
    expect(result.current.pref.system).toBe(true);
    await act(async () => reduceMotionChanged(false));
    expect(result.current.state).toBe("running");
    await act(async () => reduceMotionChanged(true));
    expect(result.current.state).toBe("still");
  });

  it("is still in an e2e build (forceReduced), whatever the phone says", async () => {
    const { result } = await ambient(undefined, true);
    expect(result.current.state).toBe("still");
    expect(result.current.pref.system).toBe(true);
    await act(async () => reduceMotionChanged(false));
    expect(result.current.state).toBe("still");
  });

  it("follows the phone when forceReduced is false", async () => {
    const { result } = await ambient(undefined, false);
    expect(result.current.state).toBe("running");
    expect(result.current.pref.system).toBe(false);
  });

  it("is still under the app's Reduce motion choice, and runs again when it is turned off", async () => {
    const store = memoryMotionPreferenceStore();
    const { result } = await ambient(store);
    await act(async () => result.current.pref.setChosen(true));
    expect(result.current.state).toBe("still");
    expect(store.read()).toBe(true);
    await act(async () => result.current.pref.setChosen(false));
    expect(result.current.state).toBe("running");
    expect(store.read()).toBe(false);
  });

  it("reads a stored choice on the first frame", async () => {
    const { result } = await ambient(memoryMotionPreferenceStore(true));
    expect(result.current.pref.chosen).toBe(true);
    expect(result.current.state).toBe("still");
  });

  it("pauses while the app is in the background and runs again when it comes back", async () => {
    const { result } = await ambient();
    await act(async () => appStateChanged("background"));
    expect(result.current.state).toBe("paused");
    await act(async () => appStateChanged("inactive"));
    expect(result.current.state).toBe("paused");
    await act(async () => appStateChanged("active"));
    expect(result.current.state).toBe("running");
  });

  it("starts paused when the app opens in the background", async () => {
    Object.defineProperty(AppState, "currentState", { value: "background", configurable: true });
    const { result } = await ambient();
    expect(result.current.state).toBe("paused");
  });

  it("asks the phone once for every screen: a header mounted later knows at once", async () => {
    seen.length = 0;
    const view = await render(tree(false));
    await act(async () => {});
    await view.rerender(tree(true));
    // No settling: the later reader has the provider's answer on its first frame.
    expect(seen[0]).toBe(false);
    expect(reduceMotionListeners).toHaveLength(1);
    expect(appStateListeners).toHaveLength(1);
  });

  it("lets go of the phone's settings when the provider goes", async () => {
    const { unmount } = await ambient();
    expect(removals).toHaveLength(2);
    await unmount();
    for (const remove of removals) {
      expect(remove).toHaveBeenCalledTimes(1);
    }
  });

  it("stores two quick taps in the order they were made", async () => {
    const { store, order, releaseFirst } = slowFirstWriteStore();
    const { result } = await ambient(store);
    await act(async () => {
      result.current.pref.setChosen(true);
      result.current.pref.setChosen(false);
    });
    expect(order).toEqual([]);
    await act(async () => releaseFirst.current());
    expect(order).toEqual([true, false]);
  });

  it("outside a provider the choice is off, so the phone alone decides", async () => {
    const { result } = await renderHook(() => useAmbientMotion());
    await act(async () => {});
    expect(result.current).toBe("running");
  });
});
