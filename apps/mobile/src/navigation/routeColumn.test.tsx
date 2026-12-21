import { act, renderHook } from "@testing-library/react-native";
import { NavigationRouteContext } from "expo-router/react-navigation";
import type { ReactNode } from "react";
import { claimWideRoute, useRouteWideSide } from "./routeColumn";

/** The navigator's route around a page, by its key. */
function OnRoute({ routeKey, children }: { routeKey: string; children: ReactNode }) {
  return (
    <NavigationRouteContext.Provider value={{ key: routeKey, name: "tools" }}>
      {children}
    </NavigationRouteContext.Provider>
  );
}

/** Drawn on the first tools route. */
function OnFirst({ children }: { children: ReactNode }) {
  return <OnRoute routeKey="tools-1">{children}</OnRoute>;
}

/** Drawn on a second tools route. */
function OnSecond({ children }: { children: ReactNode }) {
  return <OnRoute routeKey="tools-2">{children}</OnRoute>;
}

describe("routeColumn", () => {
  const releases: Array<() => void> = [];
  const claim = (routeKey: string, side: number) => {
    const release = claimWideRoute(routeKey, side);
    releases.push(release);
    return release;
  };
  // The hooks are still mounted here (the render clean-up runs after), so they hear the release.
  afterEach(async () => {
    await act(async () => {
      for (const release of releases.splice(0)) {
        release();
      }
    });
  });

  it("is the one column until the route's page claims it wide, and again once it lets go", async () => {
    const { result } = await renderHook(() => useRouteWideSide("tools-1"));
    expect(result.current).toBeNull();
    let release: (() => void) | undefined;
    await act(async () => {
      release = claim("tools-1", 88);
    });
    expect(result.current).toBe(88);
    await act(async () => release?.());
    expect(result.current).toBeNull();
    // Letting go twice takes nothing else back.
    await act(async () => release?.());
    expect(result.current).toBeNull();
  });

  it("reads the route it is drawn in when no key is given, and only that route", async () => {
    claim("tools-1", 88);
    const here = await renderHook(() => useRouteWideSide(), { wrapper: OnFirst });
    expect(here.result.current).toBe(88);
    const other = await renderHook(() => useRouteWideSide(), { wrapper: OnSecond });
    expect(other.result.current).toBeNull();
    // Outside a navigator (a test, the gallery) nothing runs wide.
    const none = await renderHook(() => useRouteWideSide());
    expect(none.result.current).toBeNull();
  });

  it.each([
    ["the first", 0],
    ["the second", 1],
  ])(
    "two claims on one route each take back only their own (%s goes first)",
    async (_name, first) => {
      const { result } = await renderHook(() => useRouteWideSide("tools-1"));
      const both: Array<() => void> = [];
      await act(async () => {
        both.push(claim("tools-1", 40), claim("tools-1", 88));
      });
      // The latest claim still shown is read.
      expect(result.current).toBe(88);
      await act(async () => both[first]?.());
      expect(result.current).toBe(first === 0 ? 88 : 40);
      await act(async () => both[1 - first]?.());
      expect(result.current).toBeNull();
    },
  );
});
