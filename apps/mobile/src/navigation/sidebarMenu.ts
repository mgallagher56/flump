import type { QuickActionKey } from "@flump/api-contract";
import { NavigationContext } from "expo-router/react-navigation";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { PageAction, PageActionsOwner, PageFocus } from "./pageActions";

/**
 * What the plus menu holds for the focused page (tablet plan, piece 2): its own actions, then the
 * person's quick actions less the ones those repeat. With the sidebar there is no plus, so the
 * focused page's host hands this to the sidebar's Add, which opens the same menu.
 */
export interface SidebarMenu {
  readonly pageActions: ReadonlyArray<PageAction>;
  readonly quickActions: ReadonlyArray<QuickActionKey>;
}

export interface SidebarMenuRegistry {
  /** The focused host's menu, replacing the last host's. */
  set(owner: PageActionsOwner, menu: SidebarMenu): void;
  /** Clears it, only if `owner` set the one held now. */
  clear(owner: PageActionsOwner): void;
}

/** Provided by the signed-in layout beside the sidebar; null outside it (tests, signed out). */
export const SidebarMenuContext = createContext<SidebarMenuRegistry | null>(null);

/** The sidebar's side of the registry. */
export interface SidebarMenuHost {
  /** The focused host's menu: null while no plus would show. */
  readonly menu: SidebarMenu | null;
  readonly registry: SidebarMenuRegistry;
}

/** The sidebar's side: the focused host's menu and the registry hosts hand it to. */
export function useSidebarMenuRegistry(): SidebarMenuHost {
  const [held, setHeld] = useState<{ owner: PageActionsOwner; menu: SidebarMenu } | null>(null);
  const registry = useMemo<SidebarMenuRegistry>(
    () => ({
      set: (owner, menu) => setHeld({ owner, menu }),
      clear: (owner) => setHeld((now) => (now?.owner === owner ? null : now)),
    }),
    [],
  );
  return { menu: held?.menu ?? null, registry };
}

/**
 * A host's side: hands `menu` to the sidebar while the host's screen is focused, and clears it on
 * blur, on unmount and when `menu` is null (offline, the keyboard open, the profile not read yet:
 * where the plus would be hidden, so there is no Add). Outside a navigator the host counts as
 * focused; outside the signed-in layout it does nothing.
 */
export function useReportSidebarMenu(menu: SidebarMenu | null): void {
  useReportSidebarMenuWithFocus(menu, useContext(NavigationContext));
}

/** `useReportSidebarMenu` with the host's focus given: undefined counts as focused. */
export function useReportSidebarMenuWithFocus(
  menu: SidebarMenu | null,
  navigation: PageFocus | undefined,
): void {
  const registry = useContext(SidebarMenuContext);
  const [owner] = useState<PageActionsOwner>(() => Symbol("host"));
  // Focus as the events tell it: `isFocused()` can still read the old state while they are sent.
  // Outside a navigator the host counts as focused; inside one, the first answer is read once the
  // host has mounted (before paint), never during render, where React Navigation warns that
  // `isFocused()` reads state the render may not commit.
  const [focused, setFocused] = useState(!navigation);
  useLayoutEffect(() => {
    setFocused(!navigation || navigation.isFocused());
  }, [navigation]);
  useEffect(() => {
    if (!navigation) {
      return;
    }
    const offFocus = navigation.addListener("focus", () => setFocused(true));
    const offBlur = navigation.addListener("blur", () => setFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);
  useEffect(() => {
    if (!registry) {
      return;
    }
    if (menu && focused) {
      registry.set(owner, menu);
    } else {
      registry.clear(owner);
    }
  }, [registry, menu, focused, owner]);
  // Gone with the host: only on unmount, so a new menu replaces the old one with no gap.
  useEffect(() => () => registry?.clear(owner), [registry, owner]);
}
