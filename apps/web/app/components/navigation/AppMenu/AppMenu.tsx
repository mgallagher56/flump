import { WAITING_IMPORTS } from "@flump/copy/importsWaiting";
import { EXAMPLE_LEAVE, PLUS_NAME } from "@flump/copy/menuWords";
import { Inbox, LogOut, UserRound } from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import { Icon, IconTile, StatusBadge } from "@repo/ui";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Form, Link, useLocation } from "react-router";
import { LeaveExample } from "~/features/example/components/LeaveExample/LeaveExample";
import { PlusTag } from "~/features/example/components/PlusTag/PlusTag";
import { useWaitingImports } from "~/hooks/useWaitingImports";
import { isUnder, navLabel } from "../buildNavManifest";
import ComingSoonTag from "../ComingSoonTag/ComingSoonTag";
import { IMPORTS_ROUTE, PROFILE_ROUTE } from "../navConfig";
import type { NavRouteItem } from "../navConfig";
import { RailTooltip } from "../RailTooltip/RailTooltip";
import {
  menuChevron,
  menuGroup,
  menuGroupButton,
  menuGroupPages,
  menuList,
  menuRow,
  menuSignOut,
  menuText,
} from "./AppMenu.styles";
import { currentMenuRow, isCurrentMenuItem } from "./appMenuEntries";

export interface AppMenuProps {
  /** `appMenuEntries`. */
  entries: Array<NavRouteItem>;
  /** Looking around with an example: no Profile, and Leave the example in place of Sign out. */
  isExample?: boolean;
}

const MenuLink: FC<{
  item: NavRouteItem & { route: string; icon?: IconComponent };
  current: boolean;
  inGroup?: boolean;
  /** For Imports: how many wait there, said in the row, and in the tooltip when the menu shows icons alone. */
  waiting?: string;
}> = ({ item, current, inGroup = false, waiting }) => {
  const { t } = useTranslation();
  const name = waiting ? WAITING_IMPORTS.menu : navLabel(t, item.label ?? item.key);
  const tag = item.comingSoon ? navLabel(t, "comingSoon") : item.plusTag ? PLUS_NAME : waiting;
  return (
    <RailTooltip label={tag ? `${name}: ${tag}` : name}>
      <Link
        aria-current={current ? "page" : undefined}
        className={menuRow({ current, inGroup })}
        to={item.route}
      >
        {item.icon && <IconTile icon={item.icon} size={24} tone="teal" />}
        <span className={menuText()}>
          <span>{name}</span>
          {item.comingSoon && <ComingSoonTag />}
          {item.plusTag && <PlusTag />}
          {waiting ? (
            <StatusBadge size="sm" variant="info">
              {waiting}
            </StatusBadge>
          ) : null}
        </span>
      </Link>
    </RailTooltip>
  );
};

/** The last row's button: Sign out, or the way out of an example. */
const leaveRow = (label: string) => (
  <RailTooltip label={label}>
    <button className={menuRow({ current: false })} type="submit">
      <IconTile icon={LogOut} size={24} tone="neutral" />
      <span className={menuText()}>{label}</span>
    </button>
  </RailTooltip>
);

const hasRoute = (item: NavRouteItem): item is NavRouteItem & { route: string } =>
  item.route !== undefined;

/**
 * The rows of the side menu tablets keep open (`SideMenu`), ending with Profile and Sign out.
 * Areas with more than one page fold, one open at a time, starting with the one that holds the
 * current page (owner, 23 December 2026). Collapsed to icons, the side menu shows every page's icon
 * at once and no names, in CSS alone (`_menuRail` in the styles).
 */
export const AppMenu: FC<AppMenuProps> = ({ entries, isExample = false }) => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const waitingImports = useWaitingImports();
  const id = useId();
  const holdsCurrent = (group: NavRouteItem) =>
    group.children?.some((page) => isCurrentMenuItem(page, pathname)) ?? false;
  const currentGroup = entries.find(holdsCurrent)?.key ?? null;
  const [openGroup, setOpenGroup] = useState(currentGroup);
  // Moving to a page in another group opens that group and folds the last one.
  const [openedFor, setOpenedFor] = useState(currentGroup);
  if (openedFor !== currentGroup) {
    setOpenedFor(currentGroup);
    setOpenGroup(currentGroup);
  }

  return (
    <div className={menuList()}>
      {entries.map((entry) => {
        if (!entry.children) {
          return hasRoute(entry) ? (
            <MenuLink current={isCurrentMenuItem(entry, pathname)} item={entry} key={entry.key} />
          ) : null;
        }
        const open = openGroup === entry.key;
        const nameId = `${id}-${entry.key}`;
        return (
          <div
            aria-labelledby={nameId}
            className={menuGroup()}
            key={entry.key}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a labelled group of links, not a fieldset or a landmark.
            role="group"
          >
            <button
              aria-controls={`${nameId}-pages`}
              aria-current={!open && holdsCurrent(entry) ? "true" : undefined}
              aria-expanded={open}
              className={menuGroupButton({ current: !open && holdsCurrent(entry) })}
              type="button"
              onClick={() => setOpenGroup(open ? null : entry.key)}
            >
              {entry.icon && <IconTile icon={entry.icon} size={24} tone="teal" />}
              <span className={menuText()} id={nameId}>
                {navLabel(t, entry.label ?? entry.key)}
              </span>
              <Icon className={menuChevron({ open })} icon={ChevronDown} size="sm" />
            </button>
            <div className={menuGroupPages({ open })} id={`${nameId}-pages`}>
              {entry.children.filter(hasRoute).map((page) => (
                <MenuLink
                  current={isCurrentMenuItem(page, pathname)}
                  inGroup
                  item={page}
                  key={page.key}
                />
              ))}
            </div>
          </div>
        );
      })}
      {isExample ? null : (
        <MenuLink
          current={currentMenuRow(pathname) === "profile"}
          item={{ key: "profile", route: PROFILE_ROUTE, icon: UserRound }}
        />
      )}
      {/* Listed only while one waits, as in the account menu. */}
      {waitingImports > 0 ? (
        <MenuLink
          current={isUnder(pathname, IMPORTS_ROUTE)}
          item={{ key: "imports", route: IMPORTS_ROUTE, icon: Inbox }}
          waiting={WAITING_IMPORTS.badge(waitingImports)}
        />
      ) : null}
      {isExample ? (
        <LeaveExample className={menuSignOut()}>{leaveRow(EXAMPLE_LEAVE)}</LeaveExample>
      ) : (
        <Form action="/logout" className={menuSignOut()} method="post">
          {leaveRow(navLabel(t, "logOut"))}
        </Form>
      )}
    </div>
  );
};
