import * as RadixDialog from "@radix-ui/react-dialog";
import { Presence } from "@radix-ui/react-presence";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FC, ReactNode, Ref } from "react";
import { createPortal } from "react-dom";
import { focusWithoutJump } from "../../primitives/Dialog/useDialogFocusReturn";
import { Icon } from "../../primitives/Icon/Icon";
import {
  navDrawerBackdrop,
  navDrawerClose,
  navDrawerFooter,
  navDrawerHeader,
  navDrawerLayer,
  navDrawerPanel,
} from "./NavDrawer.styles";

export interface NavDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** Usually `<HomeLogo decorative />`. */
  logo?: ReactNode;
  /** Navigation links. */
  children: ReactNode;
  /** Pinned to the bottom of the drawer: theme toggle, account actions. */
  footer?: ReactNode;
  /** Accessible name of the dialog. */
  label?: string;
  closeLabel?: string;
  /** Element id of the dialog, for `aria-controls` on the menu button. */
  id?: string;
  /** The edge it slides in from: the side its menu button is on. Defaults to `right`. */
  side?: "left" | "right";
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

type NavDrawerSurfaceProps = Required<
  Pick<NavDrawerProps, "closeLabel" | "id" | "label" | "side">
> &
  Pick<NavDrawerProps, "children" | "footer" | "isOpen" | "logo" | "onClose"> & {
    /** Given by Presence, which watches the panel's animation to know when the drawer has left. */
    ref?: Ref<HTMLDivElement>;
    closeRef: Ref<HTMLButtonElement>;
  };

/** The scrim and the panel, mounted while the drawer is open and until it has slid out. */
const NavDrawerSurface: FC<NavDrawerSurfaceProps> = ({
  ref,
  closeRef,
  isOpen,
  onClose,
  logo,
  children,
  footer,
  label,
  closeLabel,
  id,
  side,
}) => {
  const state = isOpen ? "open" : "closed";
  return (
    // Root and Overlay only lend the drawer Radix's scroll lock; focus, Escape and Tab stay here.
    <RadixDialog.Root open modal>
      <RadixDialog.Overlay asChild forceMount>
        <div className={navDrawerLayer()} data-testid="mobile-drawer-layer">
          <div
            aria-hidden="true"
            className={navDrawerBackdrop()}
            data-state={state}
            data-testid="mobile-drawer-backdrop"
            id="mobile-drawer-backdrop"
            onClick={onClose}
          />
          <div
            ref={ref}
            aria-label={label}
            aria-modal="true"
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a custom modal drawer with its own focus trap and motion; a native <dialog> would change focus and top-layer behaviour.
            role="dialog"
            className={navDrawerPanel({ side })}
            data-state={state}
            inert={!isOpen}
            data-testid="mobile-nav-drawer"
            id={id}
          >
            <div>
              <div className={navDrawerHeader()}>
                {logo ?? <span />}
                <button
                  aria-label={closeLabel}
                  className={navDrawerClose()}
                  ref={closeRef}
                  type="button"
                  onClick={onClose}
                >
                  <Icon icon={X} />
                </button>
              </div>
              {children}
            </div>
            {footer && <div className={navDrawerFooter()}>{footer}</div>}
          </div>
        </div>
      </RadixDialog.Overlay>
    </RadixDialog.Root>
  );
};

/**
 * The mobile navigation drawer shared by the web app and the marketing site. It opens from the
 * `TopBar` menu button below the shared nav breakpoint. Modal: focus moves in on open, Tab wraps
 * inside, Escape and the backdrop close it, and focus returns to the opener on close without
 * scrolling the page. While open the page behind does not scroll (phone audit P11, P70): the
 * drawer sits inside a Radix Dialog overlay, which applies the same remove-scroll lock as the
 * `Dialog` primitive and still lets the drawer itself scroll. It slides in from its edge and out
 * the same way; with reduced motion it shows and goes at once.
 */
export const NavDrawer: FC<NavDrawerProps> = ({
  isOpen,
  onClose,
  logo,
  children,
  footer,
  label = "Mobile Navigation Drawer",
  closeLabel = "Close navigation menu",
  id = "mobile-nav-drawer",
  side = "right",
}) => {
  const [mounted, setMounted] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  // State, not a ref: the panel mounts a render after `isOpen`, and focus must wait for it.
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  // Read through a ref so a new onClose on each parent render does not re-run the effects below
  // (which would pull focus back to the close button).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Remember the opener once per open (the portal remount must not overwrite it) and return to it.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    openerRef.current = document.activeElement as HTMLElement | null;
    return () => {
      const opener = openerRef.current;
      if (opener && typeof opener.focus === "function") {
        focusWithoutJump(opener);
      }
    };
  }, [isOpen]);

  // Focus moves in once the panel is there, and again after the portal remount on the first open.
  useEffect(() => {
    if (isOpen && panel) {
      closeRef.current?.focus();
    }
  }, [isOpen, panel]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panel) {
        return;
      }
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        return;
      }
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !panel.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen, panel]);

  const content = (
    <Presence present={isOpen}>
      <NavDrawerSurface
        closeLabel={closeLabel}
        closeRef={closeRef}
        footer={footer}
        id={id}
        isOpen={isOpen}
        label={label}
        logo={logo}
        ref={setPanel}
        side={side}
        onClose={onClose}
      >
        {children}
      </NavDrawerSurface>
    </Presence>
  );

  if (mounted && typeof document !== "undefined") {
    return createPortal(content, document.body);
  }

  return content;
};

export default NavDrawer;
