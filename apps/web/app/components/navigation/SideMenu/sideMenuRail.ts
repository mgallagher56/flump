import {
  getRememberedOpen,
  OPTIONAL_STORAGE_KEY,
  SECTION_OPEN_STORAGE_KEY,
  storeRememberedOpen,
} from "@repo/ui";

/** The side menu's name among the page sections the browser remembers as open or closed. */
const SECTION = "app.side-menu";

/** On `<html>` while the side menu is collapsed to icons; the styles do the rest. */
const RAIL_ATTRIBUTE = "data-side-menu-rail";

/**
 * Inline script for `<head>`: collapses the side menu before first paint where it was left
 * collapsed, so the page never draws at one width and jumps to the other. It reads what
 * `storeRememberedOpen` wrote, and nothing once optional storage is off.
 */
export const SIDE_MENU_INIT_SCRIPT = `
  (function() {
    try {
      var open = JSON.parse(localStorage.getItem('${SECTION_OPEN_STORAGE_KEY}') || '{}');
      if (open['${SECTION}'] === false && localStorage.getItem('${OPTIONAL_STORAGE_KEY}') !== 'off') {
        document.documentElement.setAttribute('${RAIL_ATTRIBUTE}', '');
      }
    } catch(e) {}
  })();
`;

/** What the head script does, for a page drawn afresh in the browser. */
export function restoreSideMenuRail(): void {
  document.documentElement.toggleAttribute(RAIL_ATTRIBUTE, getRememberedOpen(SECTION) === false);
}

/** Whether the side menu is collapsed to icons. */
export function isSideMenuRail(): boolean {
  return document.documentElement.hasAttribute(RAIL_ATTRIBUTE);
}

/** Collapses the side menu to icons or opens it again, and remembers it on this device. */
export function toggleSideMenuRail(): void {
  const rail = document.documentElement.toggleAttribute(RAIL_ATTRIBUTE);
  storeRememberedOpen(SECTION, !rail, true);
}
