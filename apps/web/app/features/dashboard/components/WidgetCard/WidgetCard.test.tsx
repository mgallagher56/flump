import { appLookRule } from "@repo/ui/testing/app-look";
import { act, fireEvent, render, screen } from "@testing-library/react";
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

const BOX = {
  left: 100,
  top: 200,
  width: 200,
  height: 100,
  right: 300,
  bottom: 300,
  x: 100,
  y: 200,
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

  it("adds figure grain, panel radius, depth shadow and tracks fine-pointer light when interactive", () => {
    mockMedia(true, false);
    renderCard({}, false);
    const card = screen.getByTestId("widget-card-savings");
    expect(card.getAttribute("data-grain")).toBe("figure");
    expect(card.getAttribute("data-pointer-light")).toBe("");
    expect(card.className).toContain("bdr_panel");
    expect(card.className).toContain("bx-sh_depth");
    expect(card.className).toContain("highContrast:bg-i_none");

    card.getBoundingClientRect = () => BOX as DOMRect;
    fireEvent(
      card,
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: 250,
        clientY: 225,
      }),
    );
    act(() => vi.advanceTimersByTime(16));
    expect(card.dataset.pointerLit).toBe("true");
    expect(card.style.getPropertyValue("--light-x")).toBe("75%");
    expect(card.style.getPropertyValue("--light-y")).toBe("25%");

    fireEvent(card, new PointerEvent("pointerleave", { bubbles: true, pointerType: "mouse" }));
    expect(card.dataset.pointerLit).toBeUndefined();
    expect(card.style.getPropertyValue("--light-x")).toBe("");
    expect(card.style.getPropertyValue("--light-y")).toBe("");
  });

  it("does not track pointer light in sandbox mode, on touch/coarse pointers, or under reduced motion", async () => {
    mockMedia(true, false);
    const sampleRender = renderCard({}, true);
    const sampleCard = screen.getByTestId("widget-card-savings");
    expect(sampleCard.getAttribute("data-grain")).toBe("figure");
    expect(sampleCard.getAttribute("data-pointer-light")).toBeNull();
    sampleCard.getBoundingClientRect = () => BOX as DOMRect;
    fireEvent(
      sampleCard,
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: 200,
        clientY: 250,
      }),
    );
    act(() => vi.advanceTimersByTime(16));
    expect(sampleCard.dataset.pointerLit).toBeUndefined();
    sampleRender.unmount();

    mockMedia(false, false);
    const coarseRender = renderCard({}, false);
    const coarseCard = screen.getByTestId("widget-card-savings");
    coarseCard.getBoundingClientRect = () => BOX as DOMRect;
    fireEvent(
      coarseCard,
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: 200,
        clientY: 250,
      }),
    );
    act(() => vi.advanceTimersByTime(16));
    expect(coarseCard.dataset.pointerLit).toBeUndefined();
    coarseRender.unmount();

    mockMedia(true, false);
    await act(async () => {
      document.documentElement.setAttribute("data-motion", "reduce");
      await Promise.resolve();
    });
    renderCard({}, false);
    const reducedCard = screen.getByTestId("widget-card-savings");
    reducedCard.getBoundingClientRect = () => BOX as DOMRect;
    fireEvent(
      reducedCard,
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: 200,
        clientY: 250,
      }),
    );
    act(() => vi.advanceTimersByTime(16));
    expect(reducedCard.dataset.pointerLit).toBeUndefined();
  });
});
