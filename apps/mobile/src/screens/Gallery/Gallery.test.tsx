import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, userEvent } from "@testing-library/react-native";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Gallery, GalleryComponent, PANELS } from "./Gallery";
import { GALLERY } from "./galleryEntries";
import type { GalleryEntry } from "./galleryEntries";

/** The gallery's entry for a component. */
function entryFor(component: string): GalleryEntry {
  const entry = GALLERY.find((e) => e.component === component);
  if (!entry) {
    throw new Error(`No gallery entry for ${component}`);
  }
  return entry;
}

const show = (entry: GalleryEntry) =>
  render(
    <ThemeProvider scheme="light">
      <GalleryComponent entry={entry} />
    </ThemeProvider>,
  );

describe("Gallery", () => {
  it("lists every component folder in src/components", () => {
    const folders = readdirSync(resolve(__dirname, "../../components"), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    expect(GALLERY.map((e) => e.component).sort()).toEqual(folders);
  });

  // The first draw loads every component and its states, which outgrew a test's 5 seconds.
  it("lists the components and draws one at a time, so the phone never holds them all", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Gallery />
      </ThemeProvider>,
    );
    expect(screen.getAllByRole("button")).toHaveLength(GALLERY.length);
    expect(screen.queryByText("pending")).toBeNull();
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Button" }));
    expect(screen.getByText("Button, Light")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "TickBox" })).toBeNull();
    await user.press(screen.getByRole("button", { name: "All components" }));
    expect(screen.queryByText("Button, Light")).toBeNull();
    expect(screen.getByRole("button", { name: "TickBox" })).toBeOnTheScreen();
  }, 30_000);

  it.each(GALLERY.map((entry) => [entry.component, entry] as const))(
    "%s shows in light, dark and 200%% text",
    async (component, entry) => {
      await show(entry);
      expect(PANELS.map((p) => p.title)).toEqual(["Light", "Dark", "200% text"]);
      for (const { title } of PANELS) {
        expect(screen.getByText(`${component}, ${title}`)).toBeOnTheScreen();
      }
    },
  );

  it("shows every named state once per panel", async () => {
    const button = entryFor("Button");
    expect(button.states.map((s) => s.name)).toContain("pending");
    await show(button);
    expect(screen.getAllByText("pending")).toHaveLength(PANELS.length);
  });

  it("lays each state out at the panel's full width, as a page does", async () => {
    const entry = entryFor("ChangeReviewRow");
    await show(entry);
    const [state] = entry.states;
    const name = screen.getAllByText(state?.name ?? "")[0];
    // A card sized by its words alone came out narrow and several times too tall.
    expect(viewStyle(name?.parent?.props.style).gap).toBe(8);
    expect(viewStyle(name?.parent?.props.style).alignItems).toBeUndefined();
  });

  it("draws a state with its own text size at that size in every panel: KpiStrip's four at 130%", async () => {
    const strip = entryFor("KpiStrip");
    expect(strip.states.find((s) => s.name === "fourAcrossAt130")?.textScale).toBe(1.3);
    await show(strip);
    expect(screen.getAllByText("fourAcrossAt130")).toHaveLength(PANELS.length);
  });
});
