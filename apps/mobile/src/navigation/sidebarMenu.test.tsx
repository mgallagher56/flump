import { act, renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import type { PageFocus } from "./pageActions";
import {
  SidebarMenuContext,
  useReportSidebarMenuWithFocus,
  useSidebarMenuRegistry,
} from "./sidebarMenu";
import type { SidebarMenu, SidebarMenuRegistry } from "./sidebarMenu";

const menuA: SidebarMenu = { pageActions: [], quickActions: ["addExpense"] };
const menuB: SidebarMenu = { pageActions: [], quickActions: ["checkIn"] };

/** A screen's focus that the test moves by hand. */
function fakeFocus(initially: boolean) {
  let focused = initially;
  const listeners = { focus: new Set<() => void>(), blur: new Set<() => void>() };
  const navigation: PageFocus = {
    isFocused: () => focused,
    addListener: (event, listener) => {
      listeners[event].add(listener);
      return () => listeners[event].delete(listener);
    },
  };
  const move = (to: boolean) => {
    focused = to;
    for (const listener of listeners[to ? "focus" : "blur"]) {
      listener();
    }
  };
  return { navigation, move };
}

describe("useSidebarMenuRegistry", () => {
  it("holds the last menu set, and clears it only for the host that set it", async () => {
    const { result } = await renderHook(() => useSidebarMenuRegistry());
    const a = Symbol("a");
    const b = Symbol("b");
    expect(result.current.menu).toBeNull();
    await act(async () => result.current.registry.set(a, menuA));
    expect(result.current.menu).toBe(menuA);
    await act(async () => result.current.registry.set(b, menuB));
    await act(async () => result.current.registry.clear(a));
    expect(result.current.menu).toBe(menuB);
    await act(async () => result.current.registry.clear(b));
    expect(result.current.menu).toBeNull();
  });
});

/** What the sidebar was last handed. */
interface Held {
  menu: SidebarMenu | null;
}

/** A registry that keeps what it was last handed, and its provider. */
function withRegistry() {
  const held: Held = { menu: null };
  const registry: SidebarMenuRegistry = {
    set: (_owner, menu) => {
      held.menu = menu;
    },
    clear: () => {
      held.menu = null;
    },
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SidebarMenuContext.Provider value={registry}>{children}</SidebarMenuContext.Provider>
  );
  return { held, wrapper };
}

describe("useReportSidebarMenuWithFocus", () => {
  it("hands the menu over while focused, clears it on blur and gives it back on focus", async () => {
    const { held, wrapper } = withRegistry();
    const focus = fakeFocus(true);
    await renderHook(() => useReportSidebarMenuWithFocus(menuA, focus.navigation), { wrapper });
    expect(held.menu).toBe(menuA);
    await act(async () => focus.move(false));
    expect(held.menu).toBeNull();
    await act(async () => focus.move(true));
    expect(held.menu).toBe(menuA);
  });

  it("never asks whether the screen is focused while rendering (React Navigation warns)", async () => {
    const { held, wrapper } = withRegistry();
    const focus = fakeFocus(true);
    const duringRender: Array<boolean> = [];
    const asked = jest.spyOn(focus.navigation, "isFocused");
    await renderHook(
      () => {
        const before = asked.mock.calls.length;
        useReportSidebarMenuWithFocus(menuA, focus.navigation);
        duringRender.push(asked.mock.calls.length > before);
      },
      { wrapper },
    );
    expect(duringRender).not.toContain(true);
    expect(asked).toHaveBeenCalled();
    expect(held.menu).toBe(menuA);
  });

  it("hands nothing over from a screen that is not focused", async () => {
    const { held, wrapper } = withRegistry();
    const focus = fakeFocus(false);
    await renderHook(() => useReportSidebarMenuWithFocus(menuA, focus.navigation), { wrapper });
    expect(held.menu).toBeNull();
  });

  it("follows the menu, clears it when it goes null, and on unmount", async () => {
    const { held, wrapper } = withRegistry();
    const view = await renderHook(
      ({ menu }: { menu: SidebarMenu | null }) => useReportSidebarMenuWithFocus(menu, undefined),
      { wrapper, initialProps: { menu: menuA } },
    );
    expect(held.menu).toBe(menuA);
    await view.rerender({ menu: menuB });
    expect(held.menu).toBe(menuB);
    await view.rerender({ menu: null });
    expect(held.menu).toBeNull();
    await view.rerender({ menu: menuA });
    expect(held.menu).toBe(menuA);
    await view.unmount();
    expect(held.menu).toBeNull();
  });
});
