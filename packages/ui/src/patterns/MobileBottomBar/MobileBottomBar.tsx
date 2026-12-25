import type { FC } from "react";
import { cx } from "../../../styled-system/css";
import { defaultRenderLink, isActiveItem } from "../AppShell/AppNav.types";
import type { AppNavItem, AppNavRenderLink } from "../AppShell/AppNav.types";
import {
  mobileBottomBarIcon,
  mobileBottomBarLabel,
  mobileBottomBarItem,
  mobileBottomBarLink,
  mobileBottomBarList,
  mobileBottomBarRoot,
} from "./MobileBottomBar.styles";

/** The bar has exactly five slots; extra items are ignored. */
export const MOBILE_BOTTOM_BAR_SLOTS = 5;

export interface MobileBottomBarProps {
  /** Up to five items, Home first. A group item links to its own `href`. */
  items: Array<AppNavItem>;
  activeKey?: string;
  renderLink?: AppNavRenderLink;
  label?: string;
  className?: string;
}

export const MobileBottomBar: FC<MobileBottomBarProps> = ({
  items,
  activeKey,
  renderLink = defaultRenderLink,
  label = "Primary mobile",
  className,
}) => (
  <nav aria-label={label} className={cx(mobileBottomBarRoot(), className)}>
    <ul className={mobileBottomBarList()}>
      {items.slice(0, MOBILE_BOTTOM_BAR_SLOTS).map((item) => {
        const current = isActiveItem(item, activeKey);
        return (
          <li className={mobileBottomBarItem()} key={item.key}>
            {renderLink(
              item,
              mobileBottomBarLink(),
              <>
                {item.icon ? (
                  // A plain glyph in the item's ink (currentColor); on the current page this
                  // wrapper is the pill behind the icon. Decorative: the label names the item.
                  <span aria-hidden="true" className={mobileBottomBarIcon()} data-nav-icon="">
                    {item.icon}
                  </span>
                ) : null}
                <span className={mobileBottomBarLabel()} data-nav-label="">
                  {item.label}
                </span>
              </>,
              current ? "page" : undefined,
            )}
          </li>
        );
      })}
    </ul>
  </nav>
);

export default MobileBottomBar;
