import { Slot } from "@radix-ui/react-slot";
import type { ComponentProps, MouseEvent } from "react";
import { css, cx } from "../../../styled-system/css";
import type { RecipeVariantProps } from "../../../styled-system/css";
import { LiveRegion } from "../LiveRegion/LiveRegion";
import {
  buttonContentRecipe,
  buttonRecipe,
  buttonSavedContentRecipe,
  buttonSpinnerRecipe,
  buttonTickIconRecipe,
  iconButtonRecipe,
} from "./Button.styles";

export const buttonVariants = buttonRecipe;
export type ButtonVariants = RecipeVariantProps<typeof buttonRecipe>;

export type ButtonProps = ComponentProps<"button"> &
  ButtonVariants & {
    /** Render the single child element (e.g. a router `<Link>`) with the button styles. */
    asChild?: boolean;
    /**
     * Shows a spinner in place of the label without changing the button width. Sets
     * `aria-busy` and `aria-disabled`, stays focusable and ignores clicks until it clears.
     * With `asChild` there is no visual spinner (the child owns its content); only the ARIA
     * state and the click guard apply.
     */
    pending?: boolean;
    /**
     * E17 Demo 5: Shows save confirmation feedback ("Saved" with a tick drawing in) without
     * changing the button width, and announces the label politely. Ignores clicks while true.
     * Pass it (true or false) from the first render on a button that confirms saves, so its live
     * region is in place before the first "Saved".
     * With `asChild` there is no visual swap (the child owns its content); the announcement,
     * `data-saved` and the click guard still apply.
     */
    saved?: boolean;
    /** Label shown during save confirmation. Defaults to "Saved". */
    savedLabel?: string;
    /** The button still works while it says "Saved": one that opens the form again, not one that saves. */
    pressableWhileSaved?: boolean;
  };

/**
 * `square` lays the icon-only sizing over the button's own in one merge, so its `px: 0` replaces
 * the size's padding. As two class names both paddings stayed and the wider one won: the 56px round
 * button came out 66px wide (22 Dec 2026).
 */
const ButtonBase = ({
  asChild,
  className,
  variant,
  size,
  flush,
  square = false,
  pending = false,
  saved,
  savedLabel = "Saved",
  pressableWhileSaved = false,
  children,
  onClick,
  ...props
}: ButtonProps & { square?: boolean }) => {
  const isSaved = saved === true;
  const classes = cx(
    square && size !== "icon"
      ? css(
          buttonRecipe.raw({ variant, size }),
          iconButtonRecipe.raw({ size, flush: flush === "end" ? flush : undefined }),
        )
      : buttonRecipe({ variant, size, flush }),
    className,
  );
  const busy = pending ? ({ "aria-busy": true, "aria-disabled": true } as const) : {};
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (pending || (isSaved && !pressableWhileSaved)) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };

  const control = asChild ? (
    <Slot
      className={classes}
      data-saved={isSaved ? "true" : undefined}
      data-variant={variant ?? "primary"}
      {...busy}
      onClick={handleClick}
      {...props}
    >
      {children}
    </Slot>
  ) : (
    // oxlint-disable-next-line react/button-has-type -- type comes through props; unset it stays the HTML default, submit, which forms rely on.
    <button
      className={classes}
      data-saved={isSaved ? "true" : undefined}
      data-variant={variant ?? "primary"}
      {...busy}
      onClick={handleClick}
      {...props}
    >
      {isSaved ? (
        <>
          {/* The label stays (transparent) so the width and accessible name hold, as in pending. */}
          <span className={buttonContentRecipe({ pending: true })}>{children}</span>
          <span aria-hidden="true" className={buttonSavedContentRecipe()}>
            <span className={buttonTickIconRecipe()}>
              <svg
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="3"
                viewBox="0 0 24 24"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </span>
            {savedLabel}
          </span>
        </>
      ) : pending ? (
        <>
          <span className={buttonContentRecipe({ pending })}>{children}</span>
          <span aria-hidden="true" className={buttonSpinnerRecipe()} />
        </>
      ) : (
        children
      )}
    </button>
  );

  // A save-confirming button (one given `saved` at all) carries a polite live region beside it, so
  // "Saved" is spoken: the visible swap is hidden from assistive technology, and a live region
  // inside a button is not reliably read.
  if (saved === undefined) {
    return control;
  }
  return (
    <>
      {control}
      <LiveRegion
        announceInitial
        debounceMs={0}
        message={isSaved ? savedLabel : ""}
        visuallyHidden
      />
    </>
  );
};

/**
 * A button. It renders `data-variant` with its resolved variant ("primary" when none is given), so
 * page tests can find the primary action (`expectPageRules` allows at most one, E16 P7.4).
 */
export const Button = (props: ButtonProps) => <ButtonBase {...props} />;

export type IconButtonProps = Omit<ButtonProps, "asChild" | "size" | "aria-label" | "flush"> & {
  /** At the end of a row: its glyph, not its unseen edge, lines up with the row's end. */
  flush?: "end";
  /** Required accessible name, used as `aria-label`. */
  label: string;
  size?: "sm" | "md" | "lg";
  /** Reserved for the Tooltip primitive (T2.7); accepted but not rendered yet. */
  tooltip?: string;
};

/** Icon-only button. Pass a decorative icon as the child; `label` names it for assistive tech. */
export const IconButton = ({
  label,
  size = "md",
  variant = "ghost",
  className,
  tooltip: _tooltip,
  ...props
}: IconButtonProps) => (
  <ButtonBase
    {...props}
    square
    aria-label={label}
    className={className}
    size={size}
    variant={variant}
  />
);

export type ButtonLinkProps = ComponentProps<"a"> &
  Omit<ButtonVariants, "size" | "flush"> & {
    size?: "sm" | "md" | "lg";
    /** Style the single child (e.g. a router `<Link to>`) instead of rendering an `<a>`. */
    asChild?: boolean;
  };

/**
 * An anchor styled as a button. Pass `href` for a plain link, or `asChild` with your router's
 * link component; this package never imports a router.
 */
export const ButtonLink = ({
  asChild,
  className,
  variant,
  size,
  children,
  ...props
}: ButtonLinkProps) => {
  const Comp = asChild ? Slot : "a";
  return (
    <Comp
      className={cx(buttonRecipe({ variant, size }), className)}
      data-variant={variant ?? "primary"}
      {...props}
    >
      {children}
    </Comp>
  );
};

export default Button;
