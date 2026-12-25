import { QUICK_ACTION_LABELS } from "@flump/api-contract";
import type { QuickActionKey } from "@flump/api-contract";
import { Plus, SlidersHorizontal } from "@flump/icons/web";
import { Icon, IconButton, Menu, useRegisteredPageActions } from "@repo/ui";
import type { MenuEntry, PageAction } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { useNavigate } from "react-router";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useScrollingDown } from "~/hooks/useScrollingDown";
import { useSpaces } from "~/hooks/useSpaces";
import {
  QUICK_ACTION_ICONS,
  QUICK_ACTION_ROUTES,
  QUICK_ACTIONS_BUTTON_ID,
  QUICK_ACTIONS_SETTING_ROUTE,
  quickActionsFor,
} from "../quickActions";
import type { QuickActionsProfile } from "../quickActions";
import { BUSINESS_ADDS } from "./businessAdds";
import { quickActionsMenu, quickActionsSpot } from "./QuickActionsButton.styles";

const QUICK_ACTIONS_COPY = {
  button: "Quick actions",
  onThisPage: "On this page",
  yours: "Your quick actions",
  choose: "Choose quick actions",
} as const;

export interface QuickActionsMenuInput {
  /** The current page's main actions, registered by its `PageHeader`. */
  pageActions: ReadonlyArray<PageAction>;
  /** The person's quick actions, already resolved (order kept, unavailable ones dropped). */
  quickActions: ReadonlyArray<QuickActionKey>;
  /** Runs a chosen entry: an action's own `onSelect`, or a link to follow. */
  run: (target: { onSelect?: () => void; href?: string }) => void;
}

/**
 * A page's actions with its main action (`primary`, the default variant) first and companions
 * after, each keeping its order. A section draws the companion before the main action, at the
 * row's end, but a menu leads with the main one.
 */
const primaryFirst = (actions: ReadonlyArray<PageAction>): Array<PageAction> => [
  ...actions.filter((a) => (a.variant ?? "primary") === "primary"),
  ...actions.filter((a) => (a.variant ?? "primary") !== "primary"),
];

type Run = QuickActionsMenuInput["run"];

const pageEntry = (action: PageAction, run: Run): MenuEntry => ({
  id: `quick-page-${action.id}`,
  label: action.label,
  icon: action.icon,
  onSelect: () => run({ onSelect: action.onSelect, href: action.href }),
});

/** The menu inside the business: what the page adds, then what the other pages do. */
export function buildBusinessAddMenu(
  pageActions: ReadonlyArray<PageAction>,
  run: Run,
): Array<MenuEntry> {
  const here = new Set(pageActions.map((action) => action.id));
  return [
    ...pageActions.map((action) => pageEntry(action, run)),
    ...BUSINESS_ADDS.filter(({ id }) => !here.has(id)).map(({ id, label, icon, href }) => ({
      id: `quick-${id}`,
      label,
      icon,
      onSelect: () => run({ href }),
    })),
  ];
}

/**
 * The menu: "On this page" (the page's own main actions, the main one first), "Your quick actions" (without any the
 * page already lists) and the link to choose them in Settings. A part with nothing in it is left
 * out with its label.
 */
export function buildQuickActionsMenu({
  pageActions,
  quickActions,
  run,
}: QuickActionsMenuInput): Array<MenuEntry> {
  const onThisPage = new Set(pageActions.map((a) => a.quickAction).filter(Boolean));
  const yours = quickActions.filter((key) => !onThisPage.has(key));
  const entries: Array<MenuEntry> = [];
  if (pageActions.length > 0) {
    entries.push({
      type: "label",
      id: "quick-actions-page-label",
      label: QUICK_ACTIONS_COPY.onThisPage,
    });
    for (const action of primaryFirst(pageActions)) {
      entries.push(pageEntry(action, run));
    }
  }
  if (yours.length > 0) {
    if (entries.length > 0) {
      entries.push({ type: "separator", id: "quick-actions-yours-separator" });
    }
    entries.push({
      type: "label",
      id: "quick-actions-yours-label",
      label: QUICK_ACTIONS_COPY.yours,
    });
    for (const key of yours) {
      entries.push({
        id: `quick-${key}`,
        label: QUICK_ACTION_LABELS[key],
        icon: QUICK_ACTION_ICONS[key],
        onSelect: () => run({ href: QUICK_ACTION_ROUTES[key] }),
      });
    }
  }
  if (entries.length > 0) {
    entries.push({ type: "separator", id: "quick-actions-choose-separator" });
  }
  entries.push({
    id: "quick-actions-choose",
    label: QUICK_ACTIONS_COPY.choose,
    icon: SlidersHorizontal,
    onSelect: () => run({ href: QUICK_ACTIONS_SETTING_ROUTE }),
  });
  return entries;
}

export interface QuickActionsButtonProps {
  /** Signed in: the button shows on every signed-in app page. Signed out it is not drawn. */
  user?: unknown;
  /** The saved profile: its `quickActions`, switched-off pages and main work. */
  profile?: QuickActionsProfile | null;
}

/**
 * Follows a menu entry once the menu has closed (the select closes it in the same event), with
 * focus put back on the button first, so a dialog it opens returns focus there on closing.
 */
export const useRunEntry = (buttonId: string): QuickActionsMenuInput["run"] => {
  const navigate = useNavigate();
  return ({ onSelect, href }) => {
    setTimeout(() => {
      document.getElementById(buttonId)?.focus();
      if (onSelect) {
        onSelect();
      } else if (href) {
        void navigate(href);
      }
    }, 0);
  };
};

/**
 * The phone quick actions button (owner, 10 Dec 2026): one round plus above the bottom bar on
 * every signed-in app page, below md only. Pages show no in-page main button on a phone, so its
 * menu is the one place for them. A real menu (the `Menu` primitive): focus moves into it, arrow
 * keys move between items, and Escape closes it and returns focus to the plus. The menu does not
 * animate under reduced motion (the primitive's motion is `_motionSafe`). It fades away while the
 * page scrolls down, so it never covers what is being read, and is back when the scroll stops or
 * turns upwards (STYLE-GUIDE 11.1); never while its menu is open or it holds focus.
 */
export const QuickActionsButton: FC<QuickActionsButtonProps> = ({ user, profile }) => {
  const pageActions = useRegisteredPageActions();
  const [open, setOpen] = useState(false);
  const features = useRolloutFeatures();
  const { inBusiness } = useSpaces();
  const run = useRunEntry(QUICK_ACTIONS_BUTTON_ID);
  const scrollingDown = useScrollingDown();

  if (!user) {
    return null;
  }

  return (
    <div className={quickActionsSpot()} data-away={scrollingDown && !open ? "" : undefined}>
      <Menu
        align="end"
        aria-label={QUICK_ACTIONS_COPY.button}
        className={quickActionsMenu()}
        id="quick-actions-menu"
        items={
          inBusiness
            ? buildBusinessAddMenu(pageActions, run)
            : buildQuickActionsMenu({
                pageActions,
                quickActions: quickActionsFor(profile, features),
                run,
              })
        }
        open={open}
        side="top"
        onOpenChange={setOpen}
        trigger={
          <IconButton
            data-testid={QUICK_ACTIONS_BUTTON_ID}
            id={QUICK_ACTIONS_BUTTON_ID}
            label={QUICK_ACTIONS_COPY.button}
            size="lg"
            variant="primary"
          >
            <Icon icon={Plus} size="md" />
          </IconButton>
        }
      />
    </div>
  );
};
