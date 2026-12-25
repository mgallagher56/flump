import { useEffect, useRef } from "react";
import type { FC } from "react";
import { cx } from "../../../styled-system/css";
import { followOverflowCue, scrollItemIntoView, updateOverflowCue } from "../../hooks/scrollStrip";
import { useSlidingMarker } from "../../hooks/useSlidingMarker";
import { defaultRenderLink } from "../AppShell/AppNav.types";
import type { AppNavChild, AppNavRenderLink } from "../AppShell/AppNav.types";
import {
  areaTabsBadge,
  areaTabsFullLabel,
  areaTabsInner,
  areaTabsItem,
  areaTabsLink,
  areaTabsList,
  areaTabsRoot,
  areaTabsScroller,
  areaTabsShortLabel,
} from "./AreaTabs.styles";

const CURRENT = '[aria-current="page"]';

export interface AreaTab extends AppNavChild {
  /** The name to show on phones, where the full one is too long to fit beside its neighbours. */
  shortLabel?: string;
}

export interface AreaTabsProps {
  /** The pages of the area, in the order the menus list them. */
  items: ReadonlyArray<AreaTab>;
  activeKey?: string;
  /** Names the row for a screen reader, for example "Income pages". */
  label: string;
  /** Link slot, so the ui package needs no router. Defaults to a plain anchor. */
  renderLink?: AppNavRenderLink;
  /** The page in view is one narrower column (Settings), so the row starts where it does. */
  narrow?: boolean;
  className?: string;
}

/**
 * The pages of one area as a row of links under the top bar (owner, 23 December 2026), in place of
 * a menu that opens from the area's name. They are links to pages with their own addresses, so the
 * row is a labelled navigation landmark with `aria-current`, not ARIA tabs: a new tab, Back and a
 * bookmark all work. In-page view switching stays with `Tabs`, whose raised pill sets it apart from
 * this row's line. With one page or none there is nothing to choose, so it draws nothing.
 */
export const AreaTabs: FC<AreaTabsProps> = ({
  items,
  activeKey,
  label,
  renderLink = defaultRenderLink,
  narrow,
  className,
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  useSlidingMarker(listRef, { selector: CURRENT, current: activeKey });

  // The current page is in view when the row scrolls, on arrival and after a move.
  useEffect(() => {
    scrollItemIntoView(scrollerRef.current, CURRENT);
    updateOverflowCue(scrollerRef.current);
  }, [activeKey]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    return scroller ? followOverflowCue(scroller) : undefined;
  }, [items]);

  if (items.length < 2) {
    return null;
  }
  return (
    <nav aria-label={label} className={cx(areaTabsRoot(), className)} data-area-tabs="">
      <div className={areaTabsInner({ narrow })}>
        <div className={areaTabsScroller()} ref={scrollerRef}>
          <ul className={areaTabsList()} ref={listRef}>
            {items.map((item) => (
              <li className={areaTabsItem()} key={item.key}>
                {renderLink(
                  item,
                  areaTabsLink(),
                  <>
                    <span
                      className={areaTabsFullLabel({ hasShort: item.shortLabel !== undefined })}
                    >
                      {item.label}
                    </span>
                    {item.shortLabel !== undefined && (
                      <span className={areaTabsShortLabel()}>{item.shortLabel}</span>
                    )}
                    {item.badge !== undefined && (
                      <span className={areaTabsBadge()}>{item.badge}</span>
                    )}
                  </>,
                  item.key === activeKey ? "page" : undefined,
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </nav>
  );
};

export default AreaTabs;
