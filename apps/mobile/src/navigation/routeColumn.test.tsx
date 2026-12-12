import { act, renderHook } from "@testing-library/react-native";
import { NavigationRouteContext } from "expo-router/react-navigation";
import type { ReactNode } from "react";
import { setRouteColumn, useRouteColumn } from "./routeColumn";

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
  afterEach(() => {
    setRouteColumn("tools-1", null);
    setRouteColumn("tools-2", null);
  });

  it("is the one column until the route's page says it runs wide, and again once it goes", async () => {
    const { result } = await renderHook(() => useRouteColumn("tools-1"));
    expect(result.current).toBe("column");
    await act(async () => setRouteColumn("tools-1", "wide"));
    expect(result.current).toBe("wide");
    await act(async () => setRouteColumn("tools-1", "column"));
    expect(result.current).toBe("column");
    await act(async () => setRouteColumn("tools-1", "wide"));
    await act(async () => setRouteColumn("tools-1", null));
    expect(result.current).toBe("column");
  });

  it("reads the route it is drawn in when no key is given, and only that route", async () => {
    setRouteColumn("tools-1", "wide");
    const here = await renderHook(() => useRouteColumn(), { wrapper: OnFirst });
    expect(here.result.current).toBe("wide");
    const other = await renderHook(() => useRouteColumn(), { wrapper: OnSecond });
    expect(other.result.current).toBe("column");
    // Outside a navigator (a test, the gallery) nothing runs wide.
    const none = await renderHook(() => useRouteColumn());
    expect(none.result.current).toBe("column");
  });
});
