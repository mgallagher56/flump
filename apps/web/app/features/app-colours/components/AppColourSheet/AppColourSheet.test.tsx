// @vitest-environment node
import { COLOUR_SHEET_VERSION } from "@flump/tokens/colour-sheet-version";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { AppColourSheet } from "./AppColourSheet";

const root = vi.hoisted(() => ({ data: {} as { appColoursHref?: string | null } }));
vi.mock("~/hooks/useRootData", () => ({ useRootData: () => root.data }));

describe("<AppColourSheet />", () => {
  beforeEach(() => {
    root.data = {};
  });

  it("links the stylesheet once, however many ask for it", () => {
    root.data = { appColoursHref: "/assets/app-colours.css" };
    const page = renderToString(
      <>
        <AppColourSheet />
        <AppColourSheet />
      </>,
    );
    expect(page.match(/href="\/assets\/app-colours\.css"/g)).toHaveLength(1);
  });

  it("links a sheet of its own for a colour of the person's own", () => {
    root.data = { appColoursHref: "/assets/app-colours.css" };
    const page = renderToString(<AppColourSheet colour="#d5a0d8" />);
    expect(page).toContain(`href="/app-colour/d5a0d8?v=${COLOUR_SHEET_VERSION}"`);
    expect(page).not.toContain("app-colours.css");
  });

  it("links nothing where the colours are not open", () => {
    expect(renderToString(<AppColourSheet />)).toBe("");
  });
});
