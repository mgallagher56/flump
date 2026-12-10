import type { IconComponent } from "@flump/icons/web";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { FC, MouseEvent, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { Button } from "../../primitives/Button/Button";
import { Icon } from "../../primitives/Icon/Icon";
import { pageActions } from "./PageActions.styles";

/**
 * One of a page's main actions, described once by the page (button placement, owner option B,
 * 10 Dec 2026). The page passes the same list to its `PageHeader` and to the section the action
 * acts on: the section draws it from md, and the header hands it to the phone quick actions
 * button, whose menu lists it under "On this page" below md. A description, not a node, so a menu
 * can draw it as a menu item.
 */
export interface PageAction {
  /** Id and data-testid of the button in the section spot. */
  id: string;
  /** Sentence case, en-GB: "Add account". */
  label: string;
  /** Leading icon. The main action always has one (Plus for an add). */
  icon?: IconComponent;
  /** `primary` (the default) is the page's main action; `outline` is a companion beside it. */
  variant?: "primary" | "outline";
  /**
   * A link that still works before the page has hydrated (#701), for example
   * "/app/accounts?add=1". With `onSelect` too, a click runs `onSelect` and the link is not followed.
   */
  href?: string;
  /** Runs on click: opens the add dialog or the flow in place. */
  onSelect?: () => void;
  /**
   * The phone quick action this action stands for (a key from `@flump/api-contract`
   * quick-actions, for example "addAccount"), so the quick actions menu does not list it twice.
   */
  quickAction?: string;
}

export interface PageActionsProps {
  /** Drawn on the section heading (or the list's links row), from md, every action in order. */
  actions: ReadonlyArray<PageAction>;
  className?: string;
}

const ActionButton: FC<{ action: PageAction }> = ({ action }) => {
  const variant = action.variant ?? "primary";
  const content = (
    <>
      {action.icon ? (
        // A filled primary shows the glyph's line form; an outline button takes the small stamp.
        <Icon icon={action.icon} size="sm" stamp={variant === "outline" ? "small" : "none"} />
      ) : null}
      {action.label}
    </>
  );
  if (action.href) {
    const { onSelect } = action;
    return (
      <Button asChild size="md" variant={variant}>
        <a
          data-testid={action.id}
          href={action.href}
          id={action.id}
          onClick={
            onSelect
              ? (event: MouseEvent<HTMLAnchorElement>) => {
                  event.preventDefault();
                  onSelect();
                }
              : undefined
          }
        >
          {content}
        </a>
      </Button>
    );
  }
  return (
    <Button
      data-testid={action.id}
      id={action.id}
      size="md"
      type="button"
      variant={variant}
      onClick={action.onSelect}
    >
      {content}
    </Button>
  );
};

/**
 * Draws a page's main actions on the section they act on, from md only (`data-shown-at`). Below md
 * a page shows no in-page main button: the phone quick actions button's menu has them (owner,
 * 10 Dec 2026), so a phone and a wide screen each see the action once.
 */
export const PageActions: FC<PageActionsProps> = ({ actions, className }) => {
  if (actions.length === 0) {
    return null;
  }
  return (
    <div className={cx(pageActions(), className)} data-page-actions="section" data-shown-at="md-up">
      {actions.map((action) => (
        <ActionButton action={action} key={action.id} />
      ))}
    </div>
  );
};

interface PageActionsRegistry {
  /** Makes `actions` the current page's. Returns the call that takes them away again. */
  register: (actions: ReadonlyArray<PageAction>) => () => void;
}

const NO_ACTIONS: ReadonlyArray<PageAction> = [];
const RegistryContext = createContext<PageActionsRegistry | null>(null);
const RegisteredContext = createContext<ReadonlyArray<PageAction>>(NO_ACTIONS);

/**
 * Holds the current page's main actions for the app shell, so the phone quick actions button can
 * list them under "On this page". `PageHeader` registers its `pageActions` here. Two contexts: the
 * pages write through a stable one and never re-render when the list changes; only readers of
 * `useRegisteredPageActions` do.
 */
export const PageActionsProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const [current, setCurrent] = useState<{
    token: symbol;
    actions: ReadonlyArray<PageAction>;
  } | null>(null);
  const registry = useMemo<PageActionsRegistry>(
    () => ({
      register: (actions) => {
        const token = Symbol("page-actions");
        setCurrent({ token, actions });
        // Only takes away its own list: on a page change the next page may already have
        // registered.
        return () => setCurrent((prev) => (prev?.token === token ? null : prev));
      },
    }),
    [],
  );
  return (
    <RegistryContext.Provider value={registry}>
      <RegisteredContext.Provider value={current?.actions ?? NO_ACTIONS}>
        {children}
      </RegisteredContext.Provider>
    </RegistryContext.Provider>
  );
};

/**
 * Registers the page's main actions while the caller is mounted. Outside a `PageActionsProvider`
 * (Storybook, unit tests) it does nothing. An empty or missing list registers nothing.
 */
export const useRegisterPageActions = (actions: ReadonlyArray<PageAction> | undefined): void => {
  const registry = useContext(RegistryContext);
  // The latest list, so a page that builds a new array each render with the same actions does not
  // register again; the menu still runs the latest `onSelect`.
  const latest = useRef(actions);
  useEffect(() => {
    latest.current = actions;
  }, [actions]);
  const signature =
    actions
      ?.map((a) => [a.id, a.label, a.href ?? "", a.quickAction ?? "", a.variant ?? ""].join("|"))
      .join(",") ?? "";
  useEffect(() => {
    const list = latest.current;
    if (!registry || !list || list.length === 0) {
      return;
    }
    return registry.register(
      list.map((action) => ({
        ...action,
        onSelect: action.onSelect
          ? () => {
              const now = latest.current?.find((a) => a.id === action.id);
              (now?.onSelect ?? action.onSelect)?.();
            }
          : undefined,
      })),
    );
  }, [registry, signature]);
};

/** The current page's registered main actions, in order; empty when it has none. */
export const useRegisteredPageActions = (): ReadonlyArray<PageAction> =>
  useContext(RegisteredContext);

export default PageActions;
