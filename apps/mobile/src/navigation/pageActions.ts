import type { QuickActionKey } from "@flump/api-contract";
import { NavigationContext } from "expo-router/react-navigation";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/**
 * A page's own main action, shown under "On this page" in the plus menu (Marc, 10 Dec 2026 build
 * spec): phones have no in-page main button, so the plus is the only place for it.
 */
export interface PageAction {
  /** Stable for the page; the menu item's test id is `quick-actions-page-<id>`. */
  readonly id: string;
  readonly label: string;
  readonly onPress: () => void;
  /** The quick action this repeats, left out of "Your quick actions" while this page shows. */
  readonly sameAs?: QuickActionKey;
}

/** Which page reported the actions held: a symbol each page makes for itself. */
export type PageActionsOwner = symbol;

export interface PageActionsRegistry {
  /** The focused page's actions, replacing the last page's. */
  set(owner: PageActionsOwner, actions: ReadonlyArray<PageAction>): void;
  /** Clears them, only if `owner` set the ones held now. */
  clear(owner: PageActionsOwner): void;
  /** Takes the plus away until the function given back is called. */
  hold(owner: PageActionsOwner): () => void;
}

/** What a page tells about its focus: a navigator screen's `navigation` gives this. */
export interface PageFocus {
  isFocused(): boolean;
  addListener(event: "focus" | "blur", listener: () => void): () => void;
}

/** The host's side of the registry. */
export interface PageActionsHost {
  /** The focused page's actions. */
  readonly actions: ReadonlyArray<PageAction>;
  readonly registry: PageActionsRegistry;
  /** The focused page is a step by step task, so no plus is drawn over it (`usePlusHeld`). */
  readonly held: boolean;
}

/** Provided by the plus's host (the tabs layout, a stacked page); null outside one (tests). */
export const PageActionsContext = createContext<PageActionsRegistry | null>(null);

/**
 * The room the plus takes above the page's bottom edge, added below a scrolling page's content so
 * the last row can scroll clear of it. 0 where no plus shows.
 */
export const QuickActionsRoomContext = createContext(0);

/**
 * Whether something runs across the whole of that room, such as the switch between examples. With
 * the plus alone the room is empty but for its right end, so a page may decorate the rest.
 */
export const QuickActionsRoomFilledContext = createContext(false);

/**
 * Tells the plus's host how far the page is scrolled, on every scroll event, so the plus can fade
 * while the page scrolls down. Null where no plus shows.
 */
export const QuickActionsScrollContext = createContext<((y: number) => void) | null>(null);

const NONE: ReadonlyArray<PageAction> = [];

/** The host's side: the focused page's actions and the registry pages report them to. */
export function usePageActionsRegistry(): PageActionsHost {
  const [held, setHeld] = useState<{
    owner: PageActionsOwner;
    actions: ReadonlyArray<PageAction>;
  } | null>(null);
  const [holders, setHolders] = useState<ReadonlyArray<PageActionsOwner>>([]);
  const registry = useMemo<PageActionsRegistry>(
    () => ({
      set: (owner, actions) => setHeld({ owner, actions }),
      clear: (owner) => setHeld((now) => (now?.owner === owner ? null : now)),
      hold: (owner) => {
        setHolders((now) => [...now, owner]);
        return () => setHolders((now) => now.filter((holder) => holder !== owner));
      },
    }),
    [],
  );
  return { actions: held?.actions ?? NONE, registry, held: holders.length > 0 };
}

/**
 * A page's side: reports its own main actions to the plus menu while the page is focused. Tabs stay
 * mounted, so a tab reports on focus and clears on blur (and on unmount). Outside a navigator (a
 * screen test) the page counts as focused; outside a host it does nothing. The latest `onPress` is
 * always the one called, so a page need not keep its handlers stable.
 */
export function usePageActions(actions: ReadonlyArray<PageAction>): void {
  usePageActionsWithFocus(actions, useContext(NavigationContext));
}

/** `usePageActions` with the page's focus given: undefined counts as focused (no navigator). */
export function usePageActionsWithFocus(
  actions: ReadonlyArray<PageAction>,
  navigation: PageFocus | undefined,
): void {
  const registry = useContext(PageActionsContext);
  const latest = useRef(actions);
  useLayoutEffect(() => {
    latest.current = actions;
  }, [actions]);
  // What the menu shows changes only when an action comes, goes or is renamed.
  const shape = actions.map((a) => [a.id, a.label, a.sameAs ?? ""].join("\u0000")).join("\u0001");
  // Before the frame is drawn, so the sidebar's Add comes with the rows under it.
  useLayoutEffect(() => {
    if (!registry) {
      return;
    }
    const owner = Symbol("page");
    const shown = latest.current.map((action) => ({
      ...action,
      onPress: () => latest.current.find((a) => a.id === action.id)?.onPress(),
    }));
    const report = () => registry.set(owner, shown);
    if (!navigation || navigation.isFocused()) {
      report();
    }
    const offFocus = navigation?.addListener("focus", report);
    const offBlur = navigation?.addListener("blur", () => registry.clear(owner));
    return () => {
      offFocus?.();
      offBlur?.();
      registry.clear(owner);
    };
    // `shape` stands for `actions`: their handlers are read through `latest`.
  }, [registry, navigation, shape]);
}

/**
 * Takes the plus (and the tablet sidebar's Add) away while `held` and the page is focused. For a page showing a step by step task
 * in place (the budget setup): its own Next and Back sit where the task ends, which can be right
 * under the plus with nothing scrolled, and a quick action would leave the task half done.
 */
export function usePlusHeld(held: boolean): void {
  usePlusHeldWithFocus(held, useContext(NavigationContext));
}

/** `usePlusHeld` with the page's focus given: undefined counts as focused (no navigator). */
export function usePlusHeldWithFocus(held: boolean, navigation: PageFocus | undefined): void {
  const registry = useContext(PageActionsContext);
  useEffect(() => {
    if (!registry || !held) {
      return;
    }
    const owner = Symbol("page");
    let release: (() => void) | null = null;
    const hold = () => {
      release ??= registry.hold(owner);
    };
    const letGo = () => {
      release?.();
      release = null;
    };
    if (!navigation || navigation.isFocused()) {
      hold();
    }
    const offFocus = navigation?.addListener("focus", hold);
    const offBlur = navigation?.addListener("blur", letGo);
    return () => {
      offFocus?.();
      offBlur?.();
      letGo();
    };
  }, [registry, navigation, held]);
}
