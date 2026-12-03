import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { appLookRule } from "@repo/ui/testing/app-look";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PiggyBank } from "lucide-react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { SampleModeProvider } from "~/context/SampleModeContext";
import { SECTION_PRIORITY } from "../../sectionOrder";
import { WidgetCard } from "./WidgetCard";
import type { WidgetCardProps } from "./WidgetCard";

// The global test setup stubs Link to its children; these tests need real anchors.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const props: WidgetCardProps = {
  id: "savings",
  title: "Savings",
  icon: PiggyBank,
  label: "Savings and investments",
  figure: "£12,000",
  line: "Across your savings and investment accounts.",
  link: { to: "/app/savings", label: "Open savings" },
};

const renderCard = (overrides: Partial<WidgetCardProps> = {}, sample = false) =>
  render(
    <MemoryRouter>
      <SampleModeProvider value={sample}>
        <WidgetCard {...props} {...overrides} />
      </SampleModeProvider>
    </MemoryRouter>,
  );

const mockMedia = (fineHover: boolean, reduced = false) => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: query.includes("prefers-reduced-motion")
        ? reduced
        : query.includes("hover: hover") && query.includes("pointer: fine")
          ? fineHover
          : false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  });
};

const BOX: DOMRect = {
  left: 100,
  top: 200,
  width: 200,
  height: 100,
  right: 300,
  bottom: 300,
  x: 100,
  y: 200,
  toJSON: () => ({}),
};

describe("WidgetCard", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("data-motion");
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  });

  afterEach(() => {
    document.documentElement.removeAttribute("data-motion");
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  it("shows one figure, one line and one link under the section heading", () => {
    renderCard();
    expect(screen.getByRole("heading", { level: 3, name: "Savings" })).toBeTruthy();
    expect(screen.getByText("£12,000")).toBeTruthy();
    expect(screen.getByText(props.line as string)).toBeTruthy();
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("/app/savings");
    expect(links[0].textContent).toContain("Open savings");
  });

  it('shows "Not set" when the figure is unknown', () => {
    renderCard({ figure: null });
    expect(screen.getByText("Not set").getAttribute("data-unknown")).toBe("true");
  });

  it("shows a lock and no link in the sandbox", () => {
    renderCard({}, true);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("img", { name: "Locked in this example" })).toBeTruthy();
  });

  it("draws its section's colour on the top edge and the icon tile, with stretched-link styling", () => {
    renderCard({}, false);
    const card = screen.getByTestId("widget-card-savings");
    expect(card.getAttribute("data-section-colour")).toBe("sage");
    expect(card.className).toContain("bd-t-c_chart.series2");
    // The stamp's ink (G5, STYLE-GUIDE 2.4): ring and glyph in the section colour, the same
    // chart.series2 as the top edge, through the tile's tone and --stamp-ink in the app look.
    const tone = card.querySelector("span[data-tile-tone]")?.getAttribute("data-tile-tone");
    expect(tone).toBe("sage");
    expect(appLookRule(`[data-tile-tone="${tone}"] {`)["--stamp-ink"]).toBe(
      "var(--colors-chart-series2)",
    );
    expect(appLookRule(':where([data-look="app"]) span[data-tile-tone] {').color).toBe(
      "var(--stamp-ink)",
    );
    expect(card.className).toContain("cursor_pointer");
    const link = screen.getByTestId("widget-card-savings-link");
    expect(link.className).toContain("inset_0");
  });

  it("gives every section a top edge of the same weight, so none looks missing", () => {
    for (const id of SECTION_PRIORITY) {
      const { unmount } = renderCard({ id });
      const card = screen.getByTestId(`widget-card-${id}`);
      expect(card.className).toContain("bd-t-w_4px");
      expect(card.className).not.toMatch(/bd-t-c_(surface|border)/);
      // series7 is the same colour as chart.warning: no card may look like a warning (C8).
      expect(card.className).not.toMatch(/chart\.(series7|warning)|status\./);
      unmount();
    }
  });

  it("uses app-look card attributes, panel radius, depth shadow and tracks fine-pointer light when interactive", () => {
    mockMedia(true, false);
    renderCard({}, false);
    const card = screen.getByTestId("widget-card-savings");
    expect(card.getAttribute("data-card")).toBe("");
    expect(card.getAttribute("data-grain")).toBe("figure");
    expect(card.getAttribute("data-material")).toBe("plain");
    expect(card.getAttribute("data-elevation")).toBe("interactive");
    expect(card.getAttribute("data-surface")).toBe("default");
    expect(card.getAttribute("data-radius")).toBe("card");
    expect(card.getAttribute("data-pointer-light")).toBe("");

    // App-look stylesheet owns the card material, grain, dark overlay lift, panel radius, depth
    // shadow, secondary text lift and forced-colours/print background resets.
    expect(
      appLookRule(":is(div, section, article, aside, li)[data-card]:where([data-grain]) {")[
        "--colors-text-secondary"
      ],
    ).toBe("var(--colors-text-on-card-secondary)");
    expect(
      appLookRule(
        ':is(div, section, article, aside, li)[data-card]:where([data-grain="figure"][data-material="plain"]) {',
      )["background-image"],
    ).toBe("var(--grain-figure, none), var(--gradients-sheen)");
    expect(
      appLookRule(
        ':where(.dark, [data-theme="dark"]) :is(div, section, article, aside, li)[data-card]:where([data-grain][data-material="plain"][data-surface="default"]) {',
      )["background-color"],
    ).toBe("var(--colors-surface-overlay)");
    expect(
      appLookRule(
        ':is(div, section, article, aside, li)[data-card]:where([data-grain][data-material="plain"]):where([data-elevation="resting"], [data-elevation="interactive"]) {',
      )["box-shadow"],
    ).toBe("var(--shadows-depth)");
    expect(
      appLookRule(
        ':is(div, section, article, aside, li)[data-card]:where([data-grain][data-radius="card"]) {',
      )["border-radius"],
    ).toBe("var(--radii-panel)");
    expect(
      appLookRule(
        ":is(div, section, article, aside, li)[data-card]:where([data-grain]) {",
        "@media (forced-colors: active)",
      )["background-image"],
    ).toBe("none");
    expect(
      appLookRule(
        ":is(div, section, article, aside, li)[data-card]:where([data-grain]) {",
        "@media print",
      )["background-image"],
    ).toBe("none");

    // Recipe drops card material classes supplied by app-look, has no raw --colors-text-secondary
    // override, and gates pointer/focus light off forced colours & print.
    expect(card.className).not.toContain("bg-c_surface.card");
    expect(card.className).not.toContain("bdr_card");
    expect(card.className).not.toContain("bx-sh_card");
    expect(card.className).not.toContain("--colors-text-secondary");
    expect(card.className).toMatch(/forced-colors:_none/);
    expect(card.className).toContain("highContrast:[&[data-card]]:bg-i_none");
    expect(card.className).toContain("highContrast:[&[data-card]]:bx-sh_none");
    expect(card.className).toContain("[@media_print]:[&[data-card]]:bg-i_none");
    expect(card.className).toContain("before:highContrast:d_none");

    card.getBoundingClientRect = () => BOX;
    fireEvent(
      card,
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: 250,
        clientY: 225,
      }),
    );
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(card.dataset.pointerLit).toBe("true");
    expect(card.style.getPropertyValue("--light-x")).toBe("75%");
    expect(card.style.getPropertyValue("--light-y")).toBe("25%");

    fireEvent(card, new PointerEvent("pointerleave", { bubbles: true, pointerType: "mouse" }));
    expect(card.dataset.pointerLit).toBeUndefined();
    expect(card.style.getPropertyValue("--light-x")).toBe("");
    expect(card.style.getPropertyValue("--light-y")).toBe("");
  });

  it("shows the still top-centre focus light when keyboard-focused without a pointer", async () => {
    mockMedia(false, true);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderCard({}, false);
    const card = screen.getByTestId("widget-card-savings");
    const link = screen.getByTestId("widget-card-savings-link");

    await user.tab();
    expect(document.activeElement).toBe(link);
    expect(card.dataset.pointerLit).toBeUndefined();
    expect(card.className).toContain("--light-x_50%");
    expect(card.className).toContain("--light-y_0%");
    expect(card.className).toContain(
      "[@media_screen_and_(forced-colors:_none)]:[&:has(:focus-visible)]:before:op_1",
    );
    expect(card.matches(":has(:focus)")).toBe(true);
    expect(link.matches(":focus-visible")).toBe(true);
    expect(card.matches(":has(:focus-visible)")).toBe(true);
  });

  it("emits forced-colours and print resets alongside forced-colors: none gating in generated CSS", () => {
    const webRoot = path.resolve(__dirname, "../../../../..");
    const outDir = path.join(webRoot, "node_modules/.cache/flump-css-test");
    const outFile = path.join(outDir, "widget-card.css");
    mkdirSync(outDir, { recursive: true });
    let css = "";
    try {
      execFileSync(
        path.join(webRoot, "node_modules/.bin/panda"),
        [
          "cssgen",
          "--minimal",
          "--include=app/features/dashboard/components/WidgetCard/WidgetCard.styles.ts",
          `--outfile=${outFile}`,
        ],
        { cwd: webRoot, stdio: "pipe" },
      );
      css = readFileSync(outFile, "utf8").replaceAll(/\s+/g, " ");
    } finally {
      rmSync(outFile, { force: true });
    }
    expect(css).toContain("@media (forced-colors: active)");
    expect(css).toContain("[data-card] { background-image: none; }");
    expect(css).toContain("[data-card] { box-shadow: none; }");
    expect(css).toContain("::before { background-image: none; }");
    expect(css).toContain("::before { display: none; }");
    expect(css).toContain("@media print");
    expect(css).toContain("@media screen and (forced-colors: none)");
  });

  it("does not track pointer light in sandbox mode, on touch/coarse pointers, or under reduced motion", async () => {
    mockMedia(true, false);
    const sampleRender = renderCard({}, true);
    const sampleCard = screen.getByTestId("widget-card-savings");
    expect(sampleCard.getAttribute("data-grain")).toBe("figure");
    expect(sampleCard.getAttribute("data-elevation")).toBe("resting");
    expect(sampleCard.getAttribute("data-pointer-light")).toBeNull();
    sampleCard.getBoundingClientRect = () => BOX;
    fireEvent(
      sampleCard,
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: 200,
        clientY: 250,
      }),
    );
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(sampleCard.dataset.pointerLit).toBeUndefined();
    sampleRender.unmount();

    mockMedia(false, false);
    const coarseRender = renderCard({}, false);
    const coarseCard = screen.getByTestId("widget-card-savings");
    coarseCard.getBoundingClientRect = () => BOX;
    fireEvent(
      coarseCard,
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: 200,
        clientY: 250,
      }),
    );
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(coarseCard.dataset.pointerLit).toBeUndefined();
    coarseRender.unmount();

    mockMedia(true, false);
    await act(async () => {
      document.documentElement.setAttribute("data-motion", "reduce");
      await Promise.resolve();
    });
    renderCard({}, false);
    const reducedCard = screen.getByTestId("widget-card-savings");
    reducedCard.getBoundingClientRect = () => BOX;
    fireEvent(
      reducedCard,
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: 200,
        clientY: 250,
      }),
    );
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(reducedCard.dataset.pointerLit).toBeUndefined();
  });

  it("wires FigureWorking above the stretched link so clicking opens the working without navigating", () => {
    renderCard({
      working: {
        kind: "sum",
        figureLabel: "savings and investments",
        parts: [{ labelKey: "s1", label: "Cash ISA", sign: "+", amount: 12_000 }],
        total: 12_000,
      },
    });
    const trigger = screen.getByRole("button", {
      name: "How savings and investments is worked out",
    });
    expect(trigger.parentElement?.className).toContain("z_1");
    expect(trigger.parentElement?.className).toContain("pos_relative");
    fireEvent.click(trigger);
    expect(screen.getByText("How this is worked out")).toBeDefined();
    expect(document.querySelector("[data-figure-working-body]")?.textContent).toMatch(
      /Cash ISA.*=.*£12,000/,
    );
  });
});
