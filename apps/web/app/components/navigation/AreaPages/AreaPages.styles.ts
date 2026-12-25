import { cva } from "@repo/ui/styled-system/css";

export const areaPages = cva({
  variants: {
    show: {
      always: {},
      unlessMenuOpen: {
        _navSide: { "html:not([data-side-menu-rail]) &": { display: "none" } },
      },
      besideIcons: {
        display: "none",
        _navSide: { "html[data-side-menu-rail] &": { display: "block" } },
      },
    },
  },
});
