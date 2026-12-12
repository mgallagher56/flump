import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Gallery, PANELS } from "./Gallery";
import { GALLERY } from "./galleryEntries";

describe("Gallery", () => {
  // The first render loads every component and its states (as Accounts.test warms the engine), which
  // with S7, S8 and S10's components outgrew a test's 5 seconds; the tests then time only their own.
  beforeAll(async () => {
    await render(
      <ThemeProvider scheme="light">
        <Gallery />
      </ThemeProvider>,
    );
    screen.unmount();
  }, 30_000);

  // Both whole-Gallery renders below passed the 5 second default on CI once SheetModal joined
  // (7 December 2026), so they get the warm-up's 30 seconds too; no assertion changes.
  const RENDER_TIMEOUT_MS = 30_000;

  it("lists every component folder in src/components", () => {
    const folders = readdirSync(resolve(__dirname, "../../components"), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    expect(GALLERY.map((e) => e.component).sort()).toEqual(folders);
  });

  it(
    "shows each component in light, dark and 200% text",
    async () => {
      await render(
        <ThemeProvider scheme="light">
          <Gallery />
        </ThemeProvider>,
      );
      expect(PANELS.map((p) => p.title)).toEqual(["Light", "Dark", "200% text"]);
      for (const { component } of GALLERY) {
        for (const { title } of PANELS) {
          expect(screen.getByText(`${component}, ${title}`)).toBeOnTheScreen();
        }
      }
    },
    RENDER_TIMEOUT_MS,
  );

  it(
    "shows every named state once per panel",
    async () => {
      await render(
        <ThemeProvider scheme="light">
          <Gallery />
        </ThemeProvider>,
      );
      const button = GALLERY.find((e) => e.component === "Button");
      expect(button?.states.map((s) => s.name)).toContain("pending");
      expect(screen.getAllByText("pending")).toHaveLength(PANELS.length);
    },
    RENDER_TIMEOUT_MS,
  );

  it(
    "draws a state with its own text size at that size in every panel: KpiStrip's four at 130%",
    async () => {
      const strip = GALLERY.find((e) => e.component === "KpiStrip");
      expect(strip?.states.find((s) => s.name === "fourAcrossAt130")?.textScale).toBe(1.3);
      await render(
        <ThemeProvider scheme="light">
          <Gallery />
        </ThemeProvider>,
      );
      expect(screen.getAllByText("fourAcrossAt130")).toHaveLength(PANELS.length);
    },
    RENDER_TIMEOUT_MS,
  );
});
