import { Presence } from "@radix-ui/react-presence";
import { useState } from "react";
import type { ComponentPropsWithoutRef, FC, ReactNode } from "react";
import { disclosureClipRecipe, disclosurePanelRecipe } from "./DisclosurePanel.styles";

export interface DisclosurePanelProps extends Omit<
  ComponentPropsWithoutRef<"div">,
  "children" | "className"
> {
  /** Id for the trigger's `aria-controls`. */
  id: string;
  open: boolean;
  children: ReactNode;
  /** Look of the content: its padding, border and layout. */
  className?: string;
  /** The flex gap its parent puts above it, so that space opens and closes with it. */
  gap?: "3" | "4" | "5";
  /**
   * Whether opening and closing move. By default they do from the first change after mount, never on
   * first paint. A caller that also opens it without a press (a remembered choice) says so here.
   */
  animate?: boolean;
  /** Keeps the closed content mounted and hidden, so what was typed inside survives. */
  keepMounted?: boolean;
  /** With `keepMounted`: closed content still prints. */
  printClosed?: boolean;
}

/**
 * What a "show more" button opens: it grows to its content's height over `base` and shrinks back
 * the same way (STYLE-GUIDE 11.1), moving what is below it rather than making it jump. The caller
 * owns the button, with `aria-expanded` and `aria-controls`. With reduced motion it shows and hides
 * at once.
 */
export const DisclosurePanel: FC<DisclosurePanelProps> = ({
  open,
  children,
  className,
  gap,
  animate,
  keepMounted = false,
  printClosed = false,
  ...rest
}) => {
  const [seenOpen, setSeenOpen] = useState(open);
  const [changed, setChanged] = useState(false);
  if (open !== seenOpen) {
    setSeenOpen(open);
    setChanged(true);
  }

  const panel = (present: boolean) => (
    <div
      {...rest}
      // Out of the accessibility tree from the moment it starts to close.
      aria-hidden={open ? undefined : true}
      className={disclosurePanelRecipe({ gap, printClosed })}
      // Off once it has closed: a page being printed shows it again, and must not replay the exit.
      data-animate={present && (animate ?? changed) ? "" : undefined}
      data-hidden={present || !printClosed ? undefined : ""}
      data-state={open ? "open" : "closed"}
      hidden={!present && !printClosed}
      inert={!open}
    >
      <div className={disclosureClipRecipe()}>
        <div className={className}>{children}</div>
      </div>
    </div>
  );

  return (
    <Presence present={open}>
      {keepMounted ? ({ present }) => panel(present) : panel(true)}
    </Presence>
  );
};

export default DisclosurePanel;
