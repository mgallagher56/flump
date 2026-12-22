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

const load = async <T,>(path: string) =>
  (await import(/* @vite-ignore */ fileURLToPath(new URL(path, MOBILE_SRC)))) as T;

describe("the phone's shapes and routes are web's", () => {
  it.each([
    ["arrow-up", ArrowUp],
    ["arrow-down", ArrowDown],
    ["minus", Minus],
  ] as const)(
    "the change arrow %s draws lucide's shape, as web's HeroFigure",
    async (name, icon) => {
      const { DIRECTION_SHAPES } = await load<{
        DIRECTION_SHAPES: Record<string, ReadonlyArray<string>>;
      }>("navigation/directionShapes.ts");
      const inner = renderToStaticMarkup(createElement(icon))
        .replace(/^<svg[^>]*>/, "")
        .replace(/<\/svg>$/, "");
      const mobile = (DIRECTION_SHAPES[name] ?? []).map((d) => `<path d="${d}"></path>`).join("");
      expect(mobile).toBe(inner);
    },
  );

  it("the history route is web's", async () => {
    const shell = await load<{ NET_WORTH_HISTORY_WEB_ROUTE: string }>("navigation/shell.ts");
    expect(shell.NET_WORTH_HISTORY_WEB_ROUTE).toBe(HISTORY_HREF);
  });

  it.each([
    ["Mortgage", "mortgage"],
    ["Credit Card", "debt"],
    ["Loan", "debt"],
    ["Student Loan", "debt"],
  ])("the owner page for %s is web's route", async (type, key) => {
    const { findMorePage } = await load<{
      findMorePage: (page: string) => { webRoute: string } | undefined;
    }>("navigation/navItems.ts");
    expect(mobileOwnerPageFor(type)).not.toBeNull();
    expect(findMorePage(key)?.webRoute).toBe(ownerPageFor(type)?.to);
  });
});
