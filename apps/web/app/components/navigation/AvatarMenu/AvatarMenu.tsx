import { LogOut, Settings, UserRound } from "@flump/icons/web";
import { FloatingPanel, focusWithoutJump, Icon } from "@repo/ui";
import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { FC, KeyboardEvent, MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { Form, Link } from "react-router";
import { useHydrated } from "~/hooks/useHydrated";
import { PROFILE_ROUTE, SETTINGS_ROUTE } from "../navConfig";
import UserAvatar from "../UserAvatar";
import { avatarLink, container, divider, item, panel, srOnly, trigger } from "./AvatarMenu.styles";

interface AvatarMenuProps {
  user: unknown;
}

/** How long the menu waits after the mouse leaves, as the top bar's own hover menus do. */
const CLOSE_DELAY_MS = 150;

/**
 * The avatar in the top bar: a link to Profile, with a menu of Profile, Settings and Sign out
 * (owner, 25 December 2026). The menu opens on hover, and from the arrow beside the avatar, which
 * is a button of its own for a keyboard or a screen reader. Only the arrow is a Tab stop, as Profile
 * is the first thing in its menu and the header's stops are met on every page. A finger cannot hover, so the first tap
 * on the avatar opens the menu too and a second one goes to Profile.
 */
const AvatarMenu: FC<AvatarMenuProps> = ({ user }) => {
  const { t } = useTranslation();
  // `hover` leaves the keyboard focus where it is; `press` moves it to the first item.
  const [openBy, setOpenBy] = useState<"hover" | "press" | null>(null);
  const open = openBy !== null;
  const rootRef = useRef<HTMLDivElement>(null);
  // State, not a ref: the panel mounts a render after `open`, and focus must wait for it.
  const [menuPanel, setMenuPanel] = useState<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const touched = useRef(false);
  const menuId = useId();
  // Before hydration a click cannot open the menu, so the button says so instead of ignoring it.
  const hydrated = useHydrated();

  const close = (restoreFocus: boolean) => {
    setOpenBy(null);
    // Back to the trigger without scrolling the page to it (phone audit P12).
    if (restoreFocus && triggerRef.current) {
      focusWithoutJump(triggerRef.current);
    }
  };

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !rootRef.current?.contains(event.target)) {
        setOpenBy(null);
      }
    };
    // A menu opened by hover has no focus inside it, so Escape is heard on the page (WCAG 1.4.13).
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenBy(null);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onEscape);
    };
  }, [open]);

  useEffect(() => {
    if (openBy === "press") {
      menuPanel?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    }
  }, [openBy, menuPanel]);

  const onAvatarClick = (event: MouseEvent<HTMLAnchorElement>) => {
    const cannotHover = touched.current || window.matchMedia("(hover: none)").matches;
    touched.current = false;
    if (cannotHover && !open) {
      event.preventDefault();
      setOpenBy("press");
      return;
    }
    close(false);
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
      return;
    }
    if (event.key === "Tab") {
      close(true);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
      return;
    }
    event.preventDefault();
    const items = Array.from(
      rootRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    const active = document.activeElement;
    const index = active instanceof HTMLElement ? items.indexOf(active) : -1;
    const step = event.key === "ArrowDown" ? 1 : -1;
    items[(index + step + items.length) % items.length]?.focus();
  };

  return (
    <div
      className={container({ open })}
      ref={rootRef}
      // Mouse only: a tap also fires these, just before its click.
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse") {
          return;
        }
        clearTimeout(closeTimer.current);
        setOpenBy((current) => current ?? "hover");
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "mouse") {
          return;
        }
        clearTimeout(closeTimer.current);
        closeTimer.current = setTimeout(() => {
          // Someone using the keyboard inside the menu keeps it, wherever the mouse rests.
          if (!rootRef.current?.querySelector('[role="menu"] :focus-visible')) {
            setOpenBy(null);
          }
        }, CLOSE_DELAY_MS);
      }}
    >
      <Link
        className={avatarLink()}
        tabIndex={-1}
        to={PROFILE_ROUTE}
        onClick={onAvatarClick}
        onPointerDown={(event) => {
          touched.current = event.pointerType !== "mouse";
        }}
      >
        <span aria-hidden="true">
          <UserAvatar bordered size={26} user={user} />
        </span>
        <span className={srOnly()}>{t("yourProfile", "Your profile")}</span>
      </Link>
      <button
        aria-controls={open ? menuId : undefined}
        aria-disabled={hydrated ? undefined : true}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t("accountMenu", "Your account menu")}
        className={trigger()}
        id="avatar-menu-trigger"
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (hydrated) {
            // A menu that hover opened stays, now with the focus in it.
            setOpenBy(openBy === "press" ? null : "press");
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpenBy("press");
          }
        }}
      >
        <Icon icon={ChevronDown} size="sm" />
      </button>
      <FloatingPanel
        className={panel()}
        id={menuId}
        open={open}
        origin="topRight"
        ref={setMenuPanel}
        role="menu"
        onKeyDown={onMenuKeyDown}
      >
        <Link className={item()} role="menuitem" to={PROFILE_ROUTE} onClick={() => close(false)}>
          <Icon icon={UserRound} size="sm" />
          {t("profile", "Profile")}
        </Link>
        <Link className={item()} role="menuitem" to={SETTINGS_ROUTE} onClick={() => close(false)}>
          <Icon icon={Settings} size="sm" />
          {t("settings", "Settings")}
        </Link>
        <div aria-hidden="true" className={divider()} />
        <Form action="/logout" method="post">
          <button className={item()} role="menuitem" type="submit">
            <Icon icon={LogOut} size="sm" />
            {t("logOut", "Sign out")}
          </button>
        </Form>
      </FloatingPanel>
    </div>
  );
};

export default AvatarMenu;
