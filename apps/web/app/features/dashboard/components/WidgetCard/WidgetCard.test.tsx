import { HOME_SECTION_ORDER } from "@flump/api-contract";
import { PiggyBank } from "@flump/icons/web";
import { appLookRule } from "@repo/ui/testing/app-look";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { pandaCss } from "../../../../../test/pandaCssgen";
import type { HomeCardLineView } from "../../homeCardLines";
import { SECTION_COLOURS } from "../../sectionColours";
import { WidgetCard } from "./WidgetCard";
import type { WidgetCardProps } from "./WidgetCard";

// The global test setup stubs Link to its children; these tests need real anchors.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const LINE = "Across your savings and investment accounts.";

const props: WidgetCardProps = {
  colour: "sage",
  id: "savings",
  title: "Savings",
  icon: PiggyBank,
  label: "Savings and investments",
  figure: "£12,000",
  line: LINE,
  link: { to: "/app/savings", label: "Open savings" },
};

const GRAPH: HomeCardLineView = {
  summary: "Savings and investments of £12,000 now, and an estimate of £16,048 in December 2027.",
  estimate: "£16,048 in Dec 2027",
  notes: ["The dotted line is an estimate."],
  colour: "sage",
  ticks: [0, 100],
  labels: [],
  recorded: [[0, 80]],
  ahead: [
    [0, 80],
    [100, 20],
  ],
  checkedIn: true,
};

const renderCard = (overrides: Partial<WidgetCardProps> = {}) =>
  render(
    <MemoryRouter>
      <WidgetCard {...props} {...overrides} />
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
  // Started here and awaited in the generated CSS test, so the other tests run while Panda works.
  let generatedCss: Promise<string>;
  beforeAll(() => {
    generatedCss = pandaCss("app/features/dashboard/components/WidgetCard/WidgetCard.styles.ts");
    // Reported by the test that awaits it, not as an unhandled rejection.
    generatedCss.catch(() => undefined);
  });

  beforeEach(() => {
    document.documentElement.removeAttribute("data-motion");
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  });

  afterEach(() => {
    // Unmount first: the card watches the page's motion attribute.
    cleanup();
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

  it("draws the graph, puts the estimate in place of the line and its notes in the working", () => {
    renderCard({
      graph: GRAPH,
      working: {
        kind: "sum",
        figureLabel: "savings and investments",
        parts: [{ labelKey: "s1", label: "Cash ISA", sign: "+", amount: 12_000 }],
        total: 12_000,
        notes: ["A note of its own."],
      },
    });
    expect(screen.getByRole("img", { name: GRAPH.summary })).toBeTruthy();
    expect(document.querySelector("[data-widget-estimate]")?.textContent).toBe(
      "Estimate £16,048 in Dec 2027",
    );
    expect(screen.queryByText(LINE)).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "How savings and investments is worked out" }),
    );
    const body = document.querySelector("[data-figure-working-body]")?.textContent;
    expect(body).toContain("A note of its own.");
    expect(body).toContain("The dotted line is an estimate.");
  });

  it("keeps its line of text beside a graph with no estimate", () => {
    renderCard({ graph: { ...GRAPH, estimate: null, ahead: [] } });
    expect(screen.getByRole("img")).toBeTruthy();
    expect(screen.getByText(LINE)).toBeTruthy();
    expect(document.querySelector("[data-widget-estimate]")).toBeNull();
  });

  it("draws nothing without a graph", () => {
    renderCard();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it('shows "Not set" when the figure is unknown', () => {
    renderCard({ figure: null });
    expect(screen.getByText("Not set").getAttribute("data-unknown")).toBe("true");
  });

  it("draws its section's colour on the top edge and the icon tile, with stretched-link styling", () => {
    renderCard({});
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
    for (const id of HOME_SECTION_ORDER) {
      const { unmount } = renderCard({ id, colour: SECTION_COLOURS[id] });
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
    renderCard({});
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
        ':is(div, section, article, aside, li)[data-card]:where([data-grain]:not([data-material="paper"])):where([data-elevation="resting"], [data-elevation="interactive"]) {',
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
    // override, and gates pointer/focus light off forced colours and print.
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
    renderCard({});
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

  it("emits forced-colours and print resets alongside forced-colors: none gating in generated CSS", async () => {
    const css = await generatedCss;
    expect(css).toContain("@media (forced-colors: active)");
    expect(css).toContain("[data-card] { background-image: none; }");
    expect(css).toContain("[data-card] { box-shadow: none; }");
    expect(css).toContain("::before { background-image: none; }");
    expect(css).toContain("::before { display: none; }");
    expect(css).toContain("@media print");
    expect(css).toContain("@media screen and (forced-colors: none)");
  });

  it("does not track pointer light on touch/coarse pointers, or under reduced motion", async () => {
    mockMedia(false, false);
    const coarseRender = renderCard({});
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
    renderCard({});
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
    // In the card's top right corner: the last thing in the header row, pushed to its end (H7).
    const header = screen.getByTestId("widget-card-savings").querySelector("header");
    expect(header?.lastElementChild).toBe(trigger.parentElement);
    expect(trigger.parentElement?.className).toContain("ms_auto");
    fireEvent.click(trigger);
    expect(screen.getByText("How this is worked out")).toBeDefined();
    expect(document.querySelector("[data-figure-working-body]")?.textContent).toMatch(
      /Cash ISA.*=.*£12,000/,
    );
  });
});
