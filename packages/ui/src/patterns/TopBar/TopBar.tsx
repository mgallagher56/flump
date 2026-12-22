import { Menu } from "@flump/icons/web";
import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { FC, ReactNode, Ref } from "react";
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
}

const FlyoutGroup: FC<FlyoutGroupProps> = ({ item, active, activeKey, renderLink }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLLIElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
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
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("click", onFlyoutClick);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("click", onFlyoutClick);
    };
  }, [open]);

  return (
    <li
      className={topBarNavItem({ wideOnly: item.wideOnly })}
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
      ref={rootRef}
    >
      <button
        aria-controls={open ? panelId : undefined}
        aria-current={active ? "page" : undefined}
        aria-expanded={open}
        className={topBarLink()}
        onClick={() => setOpen((value) => !value)}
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
        <div className={topBarFlyout()} id={panelId} ref={panelRef}>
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
  linksFrom = "inline",
  menuLabel = "Open menu",
  menuExpanded,
  menuControls,
  navLabel = "Primary",
  listRef,
  controls = "standard",
  className,
}) => (
  <header className={cx(topBarRoot(), className)} data-sticky-header="" data-top-bar="">
    <div className={topBarInner({ controls })}>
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
                  renderLink={renderLink}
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
      {(actions || inlineActions || onMenuClick) && (
        <div className={topBarActions({ controls })}>
          {inlineActions && <div className={topBarInlineActions()}>{inlineActions}</div>}
          {actions}
          {/* Last on the right: the drawer it opens slides in from the right edge, and the right
              is the side a thumb reaches on a phone held in one hand, like the bar's "More". */}
          {onMenuClick && (
            <Button
              aria-controls={menuExpanded ? menuControls : undefined}
              aria-expanded={menuExpanded}
              aria-label={menuLabel}
              className={topBarMenuButton({ below: menuBelow })}
              onClick={onMenuClick}
              size="icon"
              type="button"
              variant="ghost"
            >
              <Icon icon={Menu} />
            </Button>
          )}
        </div>
      )}
    </div>
  </header>
);

export default TopBar;
