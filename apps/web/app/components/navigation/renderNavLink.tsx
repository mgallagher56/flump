import type { AppNavRenderLink } from "@repo/ui";
import { Link } from "react-router";

export interface RenderNavLinkOptions {
  /** Key of the entry that renders as a button, not a link (the bottom bar "More"). */
  buttonKey?: string;
  onButtonClick?: () => void;
  buttonLabel?: string;
  buttonExpanded?: boolean;
  /** Element id of what the button opens, set as `aria-controls` while it is open. */
  buttonControls?: string;
  /** Called after a link is followed (closes a flyout/drawer). */
  onNavigate?: () => void;
}

/** `renderLink` for the @repo/ui nav patterns: react-router `Link`, forwarding `aria-current`. */
export const createRenderNavLink =
  ({
    buttonKey,
    onButtonClick,
    buttonLabel,
    buttonExpanded,
    buttonControls,
    onNavigate,
  }: RenderNavLinkOptions = {}): AppNavRenderLink =>
  // oxlint-disable-next-line react/display-name -- a factory's returned function; a named one would trip flump/no-component-hook-factories
  (item, className, children, ariaCurrent) => {
    if (buttonKey && item.key === buttonKey) {
      return (
        <button
          aria-controls={buttonExpanded ? buttonControls : undefined}
          aria-expanded={buttonExpanded}
          aria-label={buttonLabel}
          className={className}
          data-testid={`nav-${item.key}`}
          id={`nav-${item.key}`}
          type="button"
          onClick={onButtonClick}
        >
          {children}
        </button>
      );
    }
    return (
      <Link aria-current={ariaCurrent} className={className} to={item.href} onClick={onNavigate}>
        {children}
      </Link>
    );
  };
