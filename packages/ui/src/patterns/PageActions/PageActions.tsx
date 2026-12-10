import type { IconComponent } from "@flump/icons/web";
import type { FC, MouseEvent } from "react";
import { cx } from "../../../styled-system/css";
import { Button } from "../../primitives/Button/Button";
import { Icon } from "../../primitives/Icon/Icon";
import { pageActions } from "./PageActions.styles";

/**
 * One of a page's main actions, described once by the page (button placement, owner option B,
 * 10 Dec 2026). The page passes the same list to its `PageHeader` and to the section the action
 * acts on, so one place decides what the main action is, and the phone quick actions button can
 * read the same list later. A description, not a node, so a menu can draw it as a menu item.
 */
export interface PageAction {
  /** Id and data-testid of the button in the section spot. The phone copy takes `{id}-phone`. */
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
}

export type PageActionPlacement = "section" | "header";

export interface PageActionsProps {
  actions: ReadonlyArray<PageAction>;
  /**
   * `section`: on the section heading (or the list's links row), from md, every action in order.
   * `header`: the page header's copy below md, the first primary action only, compact, until the
   * phone quick actions button takes it over (a phone header holds one action, R2-5).
   */
  placement?: PageActionPlacement;
  className?: string;
}

/** The page's main action: the first primary in the list, or none. */
export const firstPrimaryAction = (
  actions: ReadonlyArray<PageAction> | undefined,
): PageAction | undefined => actions?.find((action) => (action.variant ?? "primary") === "primary");

const ActionButton: FC<{ action: PageAction; placement: PageActionPlacement }> = ({
  action,
  placement,
}) => {
  const variant = action.variant ?? "primary";
  const id = placement === "header" ? `${action.id}-phone` : action.id;
  const size = placement === "header" ? "sm" : "md";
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
      <Button asChild size={size} variant={variant}>
        <a
          data-testid={id}
          href={action.href}
          id={id}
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
      data-testid={id}
      id={id}
      size={size}
      type="button"
      variant={variant}
      onClick={action.onSelect}
    >
      {content}
    </Button>
  );
};

/**
 * Draws a page's main actions in one spot. Each spot is drawn at one range of widths only
 * (`data-shown-at`), so a phone and a wide screen each see the action once, and page tests count
 * one primary per width.
 */
export const PageActions: FC<PageActionsProps> = ({
  actions,
  placement = "section",
  className,
}) => {
  const shown =
    placement === "header"
      ? [firstPrimaryAction(actions)].filter((a): a is PageAction => a !== undefined)
      : actions;
  if (shown.length === 0) {
    return null;
  }
  return (
    <div
      className={cx(pageActions({ placement }), className)}
      data-page-actions={placement}
      data-shown-at={placement === "header" ? "below-md" : "md-up"}
    >
      {shown.map((action) => (
        <ActionButton action={action} key={action.id} placement={placement} />
      ))}
    </div>
  );
};

export default PageActions;
