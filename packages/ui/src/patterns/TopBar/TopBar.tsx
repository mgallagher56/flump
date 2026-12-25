import { Menu } from "@flump/icons/web";
import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { Dispatch, FC, ReactNode, Ref, SetStateAction } from "react";
import { cx } from "../../../styled-system/css";
import { Button } from "../../primitives/Button/Button";
import { focusWithoutJump } from "../../primitives/Dialog/useDialogFocusReturn";
import { Icon } from "../../primitives/Icon/Icon";
import { defaultRenderLink, isActiveItem } from "../AppShell/AppNav.types";
import type { AppNavChild, AppNavItem, AppNavRenderLink } from "../AppShell/AppNav.types";
import {
  topBarActions,
  topBarBadge,
  topBarChevron,
  topBarFlyout,
  topBarFlyoutDescription,
  topBarFlyoutDivided,
  topBarFlyoutLabel,
  topBarFlyoutLabelRow,
  topBarFlyoutLink,
  topBarFlyoutText,
  topBarInlineActions,
  topBarInner,
  topBarLink,
  topBarList,
  topBarLogo,
  topBarMenuButton,
  topBarNav,
  topBarNavItem,
  topBarRoot,
} from "./TopBar.styles";

export interface TopBarProps {
  items: Array<AppNavItem>;
  /** Key of the active item (or active child, which marks its group). */
  activeKey?: string;
  /** Logo element, usually wrapped in a link home. */
  logo?: ReactNode;
  /** Over the bar and as wide, held at the top with it. */
  banner?: ReactNode;
  /** Right-hand slot: account menu, sign-in buttons. */
  actions?: ReactNode;
  /**
   * `many` for a bar with a long row of controls beside its inline links (the web app's): they sit
   * closer, with less side padding, until `NAV_SPACIOUS_BREAKPOINT`. Defaults to `standard`.
   */
  controls?: "standard" | "many";
  /**
   * Right-hand slot shown only from the shared nav breakpoint up, for controls that the mobile
   * drawer already offers (the theme toggle), so the bar fits on small screens.
   */
  inlineActions?: ReactNode;
  /** Link slot, so the ui package needs no router. Defaults to a plain anchor. */
  renderLink?: AppNavRenderLink;
  /** Shows the menu button below the shared nav breakpoint (`NAV_BREAKPOINT`) and calls this when pressed. */
  onMenuClick?: () => void;
  /**
   * Where the menu button stops showing: below `NAV_BREAKPOINT` (`inline`, default) or below
   * `NAV_WIDE_BREAKPOINT` (`wide`), for a bar whose `wideOnly` links live in the menu on tablets.
   */
  menuBelow?: "inline" | "wide";
  /**
   * The side the menu button is on, and so the side its menu opens from. `end` (default) is last on
   * the right, the side a thumb reaches on a phone held in one hand (marketing). `start` is before
   * the logo, for an app whose tablet menu is on the left (web app; owner, 24 December 2026).
   */
  menuSide?: "start" | "end";
  /**
   * Where the inline links start showing: from `NAV_BREAKPOINT` (`inline`, default) or from
   * `NAV_WIDE_BREAKPOINT` (`wide`). With `menuBelow="wide"` and `linksFrom="wide"` the bar shows
   * the menu button or the links, never both (marketing, P72).
   */
  linksFrom?: "inline" | "wide";
  menuLabel?: string;
  /** Whether the menu the button opens is showing; sets `aria-expanded` on the menu button. */
  menuExpanded?: boolean;
  /** Element id of the menu the button opens (for `aria-controls`). */
  menuControls?: string;
  /** Accessible name of the inline navigation landmark. */
  navLabel?: string;
  /** The list of links, for a bar whose current mark slides (`useSlidingMarker`, web app). */
  listRef?: Ref<HTMLUListElement>;
  className?: string;
}

interface FlyoutGroupProps {
  item: AppNavItem;
  active: boolean;
  activeKey?: string;
  renderLink: AppNavRenderLink;
  open: boolean;
  /** Held by the bar, so only one menu is ever open. */
  setOpenKey: Dispatch<SetStateAction<string | null>>;
}

/** How long a hover menu waits after the pointer leaves, so it can cross the gap to the panel. */
export const HOVER_CLOSE_DELAY_MS = 150;

const FlyoutGroup: FC<FlyoutGroupProps> = ({
  item,
  active,
  activeKey,
  renderLink,
  open,
  setOpenKey,
}) => {
  const setOpen = useCallback(
    (next: boolean) =>
      // Closing leaves another group's open menu alone.
      setOpenKey((current) => (next ? item.key : current === item.key ? null : current)),
    [item.key, setOpenKey],
  );
  /** Set while hover opened the menu, so the click that follows keeps it open. */
  const hoverOpened = useRef(false);
  /** A menu opened or confirmed by a press stays open when the mouse leaves, until dismissed. */
  const pinned = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const rootRef = useRef<HTMLLIElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  useEffect(() => {
    if (!open) {
      hoverOpened.current = false;
      pinned.current = false;
      return;
    }
    // A menu opened by hover has no focus inside it, so Escape is heard on the page (WCAG 1.4.13).
    // Escape from inside the group is handled below and does not get this far.
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (
        rootRef.current &&
        !(event.target instanceof Node && rootRef.current.contains(event.target))
      ) {
        setOpen(false);
      }
    };
    const onFlyoutClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("a, button") && panelRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onEscape);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("click", onFlyoutClick);
    return () => {
      document.removeEventListener("keydown", onEscape);
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("click", onFlyoutClick);
    };
  }, [open, setOpen]);

  return (
    <li
      className={topBarNavItem({ wideOnly: item.wideOnly, open })}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (open && next && !event.currentTarget.contains(next)) {
          setOpen(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
          if (triggerRef.current) {
            focusWithoutJump(triggerRef.current);
          }
        }
      }}
      // Mouse only: a tap also fires these, and would open the menu just before its click closed it.
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse") {
          return;
        }
        clearTimeout(closeTimer.current);
        // Opening this menu would close another one, and drop the keyboard focus inside it.
        const typing = event.currentTarget.parentElement?.querySelector(
          "[data-flyout] :focus-visible",
        );
        if (!open && !typing) {
          hoverOpened.current = true;
          setOpen(true);
        }
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "mouse" || pinned.current) {
          return;
        }
        const group = event.currentTarget;
        clearTimeout(closeTimer.current);
        closeTimer.current = setTimeout(() => {
          // Someone using the keyboard inside the menu keeps it, wherever the mouse rests.
          if (!group.querySelector(":focus-visible")) {
            setOpen(false);
          }
        }, HOVER_CLOSE_DELAY_MS);
      }}
      ref={rootRef}
    >
      <button
        aria-controls={open ? panelId : undefined}
        aria-current={active ? "page" : undefined}
        aria-expanded={open}
        className={topBarLink()}
        onClick={(event) => {
          // `detail` is 0 for a keyboard press, which always toggles.
          const keepOpen = hoverOpened.current && event.detail > 0;
          hoverOpened.current = false;
          pinned.current = keepOpen || !open;
          setOpen(pinned.current);
        }}
        ref={triggerRef}
        type="button"
      >
        {item.icon}
        <span>{item.label}</span>
        {/* Wrapped, so the tablet rule that hides link icons (direct svg children) keeps it. */}
        <span aria-hidden="true" className={topBarChevron({ open })}>
          <Icon icon={ChevronDown} size="sm" />
        </span>
      </button>
      {open && (
        <div className={topBarFlyout()} data-flyout="" id={panelId} ref={panelRef}>
          {(item.children ?? []).map((child: AppNavChild) =>
            renderLink(
              child,
              cx(topBarFlyoutLink(), child.dividerBefore ? topBarFlyoutDivided() : undefined),
              <>
                {child.icon}
                <span className={topBarFlyoutText()}>
                  <span className={topBarFlyoutLabelRow()}>
                    <span className={topBarFlyoutLabel()}>{child.label}</span>
                    {child.badge !== undefined && (
                      <span className={topBarBadge()}>{child.badge}</span>
                    )}
                  </span>
                  {child.description && (
                    <span className={topBarFlyoutDescription()}>{child.description}</span>
                  )}
                </span>
              </>,
              child.key === activeKey ? "page" : undefined,
            ),
          )}
        </div>
      )}
    </li>
  );
};

export const TopBar: FC<TopBarProps> = ({
  items,
  activeKey,
  logo,
  actions,
  inlineActions,
  renderLink = defaultRenderLink,
  onMenuClick,
  menuBelow = "inline",
  menuSide = "end",
  linksFrom = "inline",
  menuLabel = "Open menu",
  menuExpanded,
  menuControls,
  navLabel = "Primary",
  listRef,
  controls = "standard",
  banner,
  className,
}) => {
  const [openKey, setOpenKey] = useState<string | null>(null);

  const menuButton = onMenuClick && (
    <Button
      aria-controls={menuExpanded ? menuControls : undefined}
      aria-expanded={menuExpanded}
      aria-label={menuLabel}
      className={topBarMenuButton({ below: menuBelow, side: menuSide })}
      onClick={onMenuClick}
      size="icon"
      type="button"
      variant="ghost"
    >
      <Icon icon={Menu} />
    </Button>
  );

  return (
    <header className={cx(topBarRoot(), className)} data-sticky-header="" data-top-bar="">
      {banner}
      <div className={topBarInner({ controls })}>
        {menuSide === "start" && menuButton}
        {logo && <div className={topBarLogo()}>{logo}</div>}
        <nav aria-label={navLabel} className={topBarNav({ from: linksFrom })}>
          <ul className={topBarList()} ref={listRef}>
            {items.map((item) => {
              const active = isActiveItem(item, activeKey);
              if (item.children && item.children.length > 0) {
                return (
                  <FlyoutGroup
                    active={active}
                    activeKey={activeKey}
                    item={item}
                    key={item.key}
                    open={openKey === item.key}
                    renderLink={renderLink}
                    setOpenKey={setOpenKey}
                  />
                );
              }
              return (
                <li className={topBarNavItem({ wideOnly: item.wideOnly })} key={item.key}>
                  {renderLink(
                    item,
                    topBarLink(),
                    <>
                      {item.icon}
                      <span>{item.label}</span>
                      {item.badge !== undefined && (
                        <span className={topBarBadge()}>{item.badge}</span>
                      )}
                    </>,
                    active ? "page" : undefined,
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
        {(actions || inlineActions || (menuButton && menuSide === "end")) && (
          <div className={topBarActions({ controls })}>
            {inlineActions && <div className={topBarInlineActions()}>{inlineActions}</div>}
            {actions}
            {menuSide === "end" && menuButton}
          </div>
        )}
      </div>
    </header>
  );
};

export default TopBar;
