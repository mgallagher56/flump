import { WAITING_IMPORTS } from "@flump/copy/importsWaiting";
import { MONEY_HELP_TITLE } from "@flump/copy/moneyHelpTitle";
import {
  Bot,
  Calculator,
  Inbox,
  Landmark,
  Lightbulb,
  LogOut,
  MessageSquare,
  Settings,
  SlidersHorizontal,
  UserRound,
} from "@flump/icons/web";
import { FloatingPanel, focusWithoutJump, Icon, StatusBadge } from "@repo/ui";
import { ChevronDown } from "lucide-react";
import { Suspense, useEffect, useId, useRef, useState } from "react";
import type { FC, KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { Form, Link } from "react-router";
import { LazySendFeedbackDialog } from "~/features/send-feedback/lazySendFeedbackDialog";
import { useHydrated } from "~/hooks/useHydrated";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUkRules } from "~/hooks/useUkRules";
import { useWaitingImports } from "~/hooks/useWaitingImports";
import { isFeatureOn } from "~/utils/rollout";
import ComingSoonTag from "../ComingSoonTag/ComingSoonTag";
import {
  CONNECT_AI_ROUTE,
  IMPORTS_ROUTE,
  PROFILE_ROUTE,
  SETTINGS_ROUTE,
  WHAT_YOU_USE_ROUTE,
} from "../navConfig";
import UserAvatar from "../UserAvatar";
import { container, divider, item, panel, srOnly, trigger } from "./AvatarMenu.styles";

interface AvatarMenuProps {
  user: unknown;
}

/**
 * Account menu (IA review T-IA-6): Profile, Settings, Add or remove features, Connect AI, Calculators, Money guides,
 * Where to get help with money, Send feedback and Sign out.
 * It replaces the bare avatar link so these destinations share one home, and it is where help and
 * contact live in the app (UX-GUIDELINES N8), since the app footer is a single line.
 */
const AvatarMenu: FC<AvatarMenuProps> = ({ user }) => {
  const { t } = useTranslation();
  const features = useRolloutFeatures();
  const ukRules = useUkRules();
  const waitingImports = useWaitingImports();
  const [open, setOpen] = useState(false);
  // "Send feedback" opens a dialog (spec 11 Dec 2026); it outlives the menu, which closes first.
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  // State, not a ref: the panel mounts a render after `open`, and focus must wait for it.
  const [menuPanel, setMenuPanel] = useState<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  // Before hydration a click cannot open the menu, so the trigger says so instead of ignoring it.
  const hydrated = useHydrated();

  const close = (restoreFocus: boolean) => {
    setOpen(false);
    // Back to the trigger without scrolling the page to it (phone audit P12).
    if (restoreFocus && triggerRef.current) {
      focusWithoutJump(triggerRef.current);
    }
  };

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      menuPanel?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    }
  }, [open, menuPanel]);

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
    <div className={container()} ref={rootRef}>
      <button
        aria-controls={open ? menuId : undefined}
        aria-disabled={hydrated ? undefined : true}
        aria-expanded={open}
        aria-haspopup="menu"
        className={trigger()}
        id="avatar-menu-trigger"
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (hydrated) {
            setOpen((value) => !value);
          }
        }}
      >
        <span aria-hidden="true">
          <UserAvatar bordered size={26} user={user} />
        </span>
        <span className={srOnly()}>{t("accountMenu", "Your account menu")}</span>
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
        <Link
          className={item()}
          role="menuitem"
          to={WHAT_YOU_USE_ROUTE}
          onClick={() => close(false)}
        >
          <Icon icon={SlidersHorizontal} size="sm" />
          {t("whatYouUse", "Add or remove features")}
        </Link>
        {/* An area not open yet (rollout flags) is listed marked "Coming soon", as in the drawer. */}
        <Link className={item()} role="menuitem" to={CONNECT_AI_ROUTE} onClick={() => close(false)}>
          <Icon icon={Bot} size="sm" />
          {t("connectAi", "Connect AI")}
          {isFeatureOn(features, "connectAi") ? null : <ComingSoonTag />}
        </Link>
        {waitingImports > 0 ? (
          <Link className={item()} role="menuitem" to={IMPORTS_ROUTE} onClick={() => close(false)}>
            <Icon icon={Inbox} size="sm" />
            {WAITING_IMPORTS.menu}
            <StatusBadge size="sm" variant="info">
              {WAITING_IMPORTS.badge(waitingImports)}
            </StatusBadge>
          </Link>
        ) : null}
        {/* Calculators and the money guides are written for the UK, so only shown there. */}
        {ukRules ? (
          <>
            <Link className={item()} role="menuitem" to="/tools" onClick={() => close(false)}>
              <Icon icon={Calculator} size="sm" />
              {t("calculators", "Calculators")}
              {isFeatureOn(features, "calculators") ? null : <ComingSoonTag />}
            </Link>
            {/* The money guides: public reading, open to everyone, so no rollout flag. */}
            <Link className={item()} role="menuitem" to="/learn" onClick={() => close(false)}>
              <Icon icon={Lightbulb} size="sm" />
              {t("moneyGuides", "Money guides")}
            </Link>
            <Link className={item()} role="menuitem" to="/learn/help" onClick={() => close(false)}>
              <Icon icon={Landmark} size="sm" />
              {t("moneyHelp", MONEY_HELP_TITLE)}
            </Link>
          </>
        ) : null}
        <button
          aria-haspopup="dialog"
          className={item()}
          role="menuitem"
          type="button"
          onClick={() => {
            close(false);
            setFeedbackOpen(true);
          }}
        >
          <Icon icon={MessageSquare} size="sm" />
          {t("sendFeedback", "Send feedback")}
        </button>
        <div aria-hidden="true" className={divider()} />
        <Form action="/logout" method="post">
          <button className={item()} role="menuitem" type="submit">
            <Icon icon={LogOut} size="sm" />
            {t("logOut", "Sign out")}
          </button>
        </Form>
      </FloatingPanel>
      {feedbackOpen ? (
        <Suspense fallback={null}>
          <LazySendFeedbackDialog
            open
            returnFocusTo={() => triggerRef.current}
            onClose={() => setFeedbackOpen(false)}
          />
        </Suspense>
      ) : null}
    </div>
  );
};

export default AvatarMenu;
