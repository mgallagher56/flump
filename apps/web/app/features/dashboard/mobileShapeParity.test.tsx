// @vitest-environment node

import { fileURLToPath } from "node:url";
import { ownerPageFor as mobileOwnerPageFor } from "@flump/copy/accounts";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { ownerPageFor } from "~/containers/accounts/accountDetailContainer/AccountDetailContainer";
import { HISTORY_HREF } from "~/features/accounts/components/AccountsGroupList/AccountsGroupList";

/**
 * The phone's arrow shapes and page routes match web's. The mobile files sit outside this project,
 * so they are loaded by path rather than imported (as `mobileNavParity.test.tsx`).
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

interface MobileShapes {
  DIRECTION_SHAPES: Record<string, ReadonlyArray<string>>;
}
interface MobileShell {
  NET_WORTH_HISTORY_WEB_ROUTE: string;
}
interface MobileNavItems {
  findMorePage: (page: string) => { webRoute: string } | undefined;
}

const pathTo = (path: string) => fileURLToPath(new URL(path, MOBILE_SRC));

const loadShapes = async () => {
  const loaded: MobileShapes = await import(
    /* @vite-ignore */ pathTo("navigation/directionShapes.ts")
  );
  return loaded;
};
const loadShell = async () => {
  const loaded: MobileShell = await import(/* @vite-ignore */ pathTo("navigation/shell.ts"));
  return loaded;
};
const loadNavItems = async () => {
  const loaded: MobileNavItems = await import(/* @vite-ignore */ pathTo("navigation/navItems.ts"));
  return loaded;
};

describe("the phone's shapes and routes are web's", () => {
  it.each([
    ["arrow-up", ArrowUp],
    ["arrow-down", ArrowDown],
    ["minus", Minus],
  ] as const)(
    "the change arrow %s draws lucide's shape, as web's HeroFigure",
    async (name, icon) => {
      const { DIRECTION_SHAPES } = await loadShapes();
      const inner = renderToStaticMarkup(createElement(icon))
        .replace(/^<svg[^>]*>/, "")
        .replace(/<\/svg>$/, "");
      const mobile = (DIRECTION_SHAPES[name] ?? []).map((d) => `<path d="${d}"></path>`).join("");
      expect(mobile).toBe(inner);
    },
  );

  it("the history route is web's", async () => {
    const shell = await loadShell();
    expect(shell.NET_WORTH_HISTORY_WEB_ROUTE).toBe(HISTORY_HREF);
  });

  it.each([
    ["Mortgage", "mortgage"],
    ["Credit Card", "debt"],
    ["Loan", "debt"],
    ["Student Loan", "debt"],
  ])("the owner page for %s is web's route", async (type, key) => {
    const { findMorePage } = await loadNavItems();
    expect(mobileOwnerPageFor(type)).not.toBeNull();
    expect(findMorePage(key)?.webRoute).toBe(ownerPageFor(type)?.to);
  });
});
