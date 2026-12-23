import * as RadixTabs from "@radix-ui/react-tabs";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { useSlidingMarker } from "../../hooks/useSlidingMarker";
import { tabPanel, tabsList, tabsRoot, tabsScroller, tabTrigger } from "./Tabs.styles";

/**
 * Scroll `scroller` sideways just enough to show its selected tab. Only `scrollLeft` changes, so
 * the page never jumps vertically (unlike `scrollIntoView`).
 */
export const scrollSelectedTabIntoView = (scroller: HTMLElement | null): void => {
  const active = scroller?.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
  if (!scroller || !active) {
    return;
  }
  const box = scroller.getBoundingClientRect();
  const tab = active.getBoundingClientRect();
  if (tab.left < box.left) {
    scroller.scrollLeft -= box.left - tab.left;
  } else if (tab.right > box.right) {
    scroller.scrollLeft += tab.right - box.right;
  }
};

/**
 * Marks which edges of a scrolling tab list hide tabs (`data-overflow-start` / `data-overflow-end`),
 * so the scroller can fade that edge as a cue that there is more to scroll to. A list that fits
 * carries neither attribute and draws no fade.
 */
export const updateOverflowCue = (scroller: HTMLElement | null): void => {
  if (!scroller) {
    return;
  }
  const max = scroller.scrollWidth - scroller.clientWidth;
  scroller.toggleAttribute("data-overflow-start", max > 1 && scroller.scrollLeft > 1);
  scroller.toggleAttribute("data-overflow-end", max > 1 && scroller.scrollLeft < max - 1);
};

/** Elements that take keyboard focus by default (or by an explicit non-negative tabindex). */
const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  "iframe",
  "audio[controls]",
  "video[controls]",
  "summary",
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]:not([tabindex^="-"])',
].join(",");

/** True when `node` contains anything a keyboard user can tab to. */
export const hasFocusableContent = (node: HTMLElement | null): boolean =>
  Boolean(node?.querySelector(FOCUSABLE_SELECTOR));

// Replaced statically by the bundler (Vite, Storybook); declared here to avoid a node types dependency.
declare const process: { env: { NODE_ENV?: string } };

/** E16 P5: in-page view switching shows at most this many tabs. */
export const TABS_MAX_ITEMS = 4;

/**
 * Radix moves focus to a tab by script when it is clicked, and browsers then match
 * `:focus-visible`, so a mouse click drew the keyboard ring (RESCORE 3.8). A tab that takes focus
 * during a press carries `data-pointer-focus` until a key is pressed on it or it loses focus; the
 * trigger style and the apps' global ring skip it. The mark is only set by a focus that follows
 * a press, never by the press itself: Safari does not focus a clicked button, and Radix prevents
 * focus on a ctrl-click, so a later keyboard focus on that tab still shows the ring.
 */
const POINTER_FOCUS = "data-pointer-focus";
let pressedTab: HTMLElement | null = null;
const notePress = (event: { currentTarget: HTMLElement }) => {
  pressedTab = event.currentTarget;
};
const endPress = () => {
  // Radix may focus the tab just after the press ends, so forget it on the next task.
  setTimeout(() => {
    pressedTab = null;
  }, 0);
};
const markIfPressed = (event: { currentTarget: HTMLElement }) => {
  if (pressedTab === event.currentTarget) {
    event.currentTarget.setAttribute(POINTER_FOCUS, "");
  }
};
const clearPointerFocus = (event: { currentTarget: HTMLElement }) =>
  event.currentTarget.removeAttribute(POINTER_FOCUS);

export type TabsSize = "sm" | "md";

export interface TabItem {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: Array<TabItem>;
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
  /** Accessible name for the tab list. */
  "aria-label"?: string;
  /**
   * `md` (default) for page-level view switching; `sm` for tool switchers inside a region, such
   * as the `ScenarioZone` tools row.
   */
  size?: TabsSize;
  /**
   * `automatic` (default) selects a tab as soon as arrow keys focus it. Use `manual` when
   * selecting has a cost (unsaved changes, a heavy panel), so arrows only move focus and
   * Enter or Space selects.
   */
  activationMode?: "automatic" | "manual";
  /**
   * Optional panel content per tab value. Every panel stays mounted (so state such as slider
   * values survives a tab change) and the inactive ones are hidden. Rendering the panels here
   * also gives each tab a real `aria-controls` target.
   */
  panels?: Partial<Record<string, ReactNode>>;
  /** Class for each panel wrapper. */
  panelClassName?: string;
  /** `<Tabs.Panel value="...">` children, rendered below the tab list. */
  children?: ReactNode;
}

interface PanelRegistry {
  /** The id of the panel in the DOM for a tab, or null when it has gone. */
  setPanelId: (value: string, panelId: string | null) => void;
}

const PanelRegistryContext = createContext<PanelRegistry | null>(null);

export interface TabPanelProps {
  /** Must match the `value` of one of the tab items. */
  value: string;
  children?: ReactNode;
  className?: string;
  /** Keep the panel content mounted (hidden) while its tab is inactive. */
  keepMounted?: boolean;
  id?: string;
}

interface InternalPanelProps extends TabPanelProps {
  hidden?: boolean;
}

/** A tab panel (`role="tabpanel"`, labelled by its tab). Render inside `<Tabs>`. */
const TabPanel: FC<InternalPanelProps> = ({
  value,
  children,
  className,
  keepMounted,
  id,
  hidden,
}) => {
  const registry = useContext(PanelRegistryContext);
  const setPanelId = registry?.setPanelId;
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  // The registry lists the panels in the DOM, by tab. An effect, not the ref: Radix keeps the ref
  // stable, so a panel that changes its value or id never calls it again.
  useEffect(() => {
    if (!node) {
      return;
    }
    setPanelId?.(value, node.id);
    return () => setPanelId?.(value, null);
  }, [id, node, setPanelId, value]);
  // ARIA APG: a tab panel is a tab stop only when it holds nothing focusable. Radix always sets
  // tabIndex=0, so a tall panel full of controls became an extra stop (and the a11y gate found its
  // centre under the fixed mobile bar). The server and first client render keep tabIndex=0, so
  // hydration matches; after mount the panel drops out of the tab order while it has focusable
  // content, re-checked whenever its content changes.
  const [inTabOrder, setInTabOrder] = useState(true);
  useEffect(() => {
    if (!node) {
      return;
    }
    // Most mutations leave the answer as it was: set state only when it changes, so a mutation
    // that changes nothing schedules no render.
    let current: boolean | undefined;
    const update = () => {
      const next = !hasFocusableContent(node);
      if (next !== current) {
        current = next;
        setInTabOrder(next);
      }
    };
    update();
    if (typeof MutationObserver !== "function") {
      return;
    }
    const observer = new MutationObserver(update);
    observer.observe(node, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["disabled", "href", "tabindex", "contenteditable", "type", "controls"],
    });
    return () => observer.disconnect();
  }, [node]);
  return (
    <RadixTabs.Content
      ref={setNode}
      // `undefined` overrides Radix's tabIndex=0 and leaves no tabindex attribute.
      tabIndex={inTabOrder ? 0 : undefined}
      {...(id ? { id } : {})}
      {...(hidden === undefined ? {} : { hidden })}
      value={value}
      forceMount={keepMounted ? true : undefined}
      className={cx(tabPanel({ keepMounted: Boolean(keepMounted) }), className)}
    >
      {children}
    </RadixTabs.Content>
  );
};

/**
 * The one tabs component (E16 P5): a segmented tab list on Radix Tabs, at most four items (a dev
 * warning fires above that), hidden by the page when there is only one option. Add panels with the
 * `panels` prop or `<Tabs.Panel>`. At 375px a long list scrolls sideways inside itself.
 * A trigger only carries `aria-controls` when a panel for it is in the DOM (Radix keeps inactive
 * panels as hidden empty elements), so there is never a dangling reference (axe
 * `aria-valid-attr-value`), including when used as a bare segmented control.
 */
const TabsRoot: FC<TabsProps> = ({
  items,
  value,
  onValueChange,
  className,
  "aria-label": ariaLabel = "Navigation tabs",
  activationMode = "automatic",
  size = "md",
  panels,
  panelClassName,
  children,
}) => {
  // Panels register after mount, so on the server and in the first client render no trigger has
  // `aria-controls`; it is added right after hydration once the panels exist. That is intentional.
  const [panelIds, setPanelIds] = useState<ReadonlyMap<string, string>>(() => new Map());
  const setPanelId = useCallback((panelValue: string, panelId: string | null) => {
    setPanelIds((prev) => {
      if ((prev.get(panelValue) ?? null) === panelId) {
        return prev;
      }
      const next = new Map(prev);
      if (panelId === null) {
        next.delete(panelValue);
      } else {
        next.set(panelValue, panelId);
      }
      return next;
    });
  }, []);
  const registry = useMemo(() => ({ setPanelId }), [setPanelId]);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useSlidingMarker(listRef, { selector: '[role="tab"][data-state="active"]', current: value });

  // Keep the selected tab visible in a list that scrolls (on mount and when the value changes).
  useEffect(() => {
    scrollSelectedTabIntoView(scrollerRef.current);
    updateOverflowCue(scrollerRef.current);
  }, [value]);

  // The overflow cue follows scrolling and resizing. Effects only run in the browser, so the server
  // render has no cue and nothing to mismatch on hydration. Re-measured when the items change.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) {
      return;
    }
    const update = () => updateOverflowCue(scroller);
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
    observer?.observe(scroller);
    if (scroller.firstElementChild) {
      observer?.observe(scroller.firstElementChild);
    }
    return () => {
      scroller.removeEventListener("scroll", update);
      observer?.disconnect();
    };
  }, [items]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" && items.length > TABS_MAX_ITEMS) {
      // oxlint-disable-next-line eslint/no-console -- deliberate dev-only warning (E16 P5), skipped in production builds.
      console.warn(
        `Tabs: ${items.length} items given; show at most ${TABS_MAX_ITEMS} (E16 P5). Move the rest into a menu or a separate page.`,
      );
    }
  }, [items.length]);

  return (
    <PanelRegistryContext.Provider value={registry}>
      <RadixTabs.Root
        activationMode={activationMode}
        className={cx(tabsRoot(), className)}
        value={value}
        onValueChange={onValueChange}
      >
        <div className={tabsScroller()} data-tabs-scroller="" ref={scrollerRef}>
          <RadixTabs.List aria-label={ariaLabel} className={cx(tabsList({ size }))} ref={listRef}>
            {items.map((item) => (
              <RadixTabs.Trigger
                key={item.value}
                className={cx(tabTrigger({ size }))}
                disabled={item.disabled}
                value={item.value}
                onBlur={clearPointerFocus}
                onFocus={markIfPressed}
                onKeyDown={clearPointerFocus}
                onPointerCancel={endPress}
                onPointerDown={notePress}
                onPointerUp={endPress}
                // Radix always sets aria-controls, from its own panel id. Use the id of the panel in
                // the DOM, and none when this tab has no panel.
                aria-controls={panelIds.get(item.value)}
              >
                {item.label}
              </RadixTabs.Trigger>
            ))}
          </RadixTabs.List>
        </div>
        {panels
          ? items.map((item) =>
              panels[item.value] === undefined ? null : (
                <TabPanel
                  key={item.value}
                  keepMounted
                  className={panelClassName}
                  hidden={item.value !== value}
                  value={item.value}
                >
                  {panels[item.value]}
                </TabPanel>
              ),
            )
          : null}
        {children}
      </RadixTabs.Root>
    </PanelRegistryContext.Provider>
  );
};

export const Tabs = Object.assign(TabsRoot, {
  Panel: TabPanel as FC<TabPanelProps>,
});

/** @deprecated Renamed to `Tabs` (E16 P5). Kept so existing screens keep compiling. */
export const SegmentedTabs = Tabs;
/** @deprecated Use `TabsProps`. */
export type SegmentedTabsProps = TabsProps;
/** @deprecated Use `TabItem`. */
export type SegmentedTabItem = TabItem;
/** @deprecated Use `TabPanelProps`. */
export type SegmentedTabPanelProps = TabPanelProps;

export default Tabs;
