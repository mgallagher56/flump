import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { CheckInSummary as Summary } from "../../checkInModel";
import { CheckInSummary } from "./CheckInSummary";

const changes = (n: number): Summary["changed"] =>
  Array.from({ length: n }, (_, i) => ({
    accountId: `a${i}`,
    name: `Account ${i + 1}`,
    value: 1000 + i,
    previous: i === 1 ? null : 900,
    calculated: i === 0,
  }));

const setup = (summary: Partial<Summary> = {}) => {
  const onDone = vi.fn();
  const onChangeBalance = vi.fn();
  render(
    <CheckInSummary
      month="2026-11"
      onChangeBalance={onChangeBalance}
      onDone={onDone}
      summary={{
        changed: changes(2),
        netWorth: 231_400,
        change: 1250,
        previousMonth: "2026-10",
        ...summary,
      }}
    />,
  );
  return { onDone, onChangeBalance };
};

describe("CheckInSummary", () => {
  it("states it is saved, what changed and net worth against last month", () => {
    setup();
    const scene = screen.getByTestId("checkin-summary-scene");
    expect(scene.getAttribute("data-scene")).toBe("check-in-done");
    expect(scene.getAttribute("data-variant")).toBe("document");
    const orbs = Array.from(
      scene.closest<HTMLElement>("[data-checkin-scene]").querySelectorAll("[data-orb-emphasis]"),
    );
    expect(
      orbs.map((o) => [
        o.getAttribute("data-orb-tone"),
        o.getAttribute("data-orb-emphasis"),
        o.getAttribute("aria-hidden"),
      ]),
    ).toEqual([
      ["sky", "quiet", "true"],
      ["violet", "quiet", "true"],
    ]);
    expect(screen.getByRole("heading", { name: "November is checked in." })).toBeDefined();
    expect(screen.getByRole("heading", { name: "What changed" })).toBeDefined();
    expect(screen.getByText("Account 1")).toBeDefined();
    expect(screen.getByText("Calculated")).toBeDefined();
    expect(screen.getByText("Up £1,250 on October 2026.")).toBeDefined();
  });

  it("shows each change from the old figure to the new one, in whole pounds", () => {
    setup();
    expect(screen.getByText("£900 to £1,000")).toBeDefined();
    // With no saved balance before, the new figure stands alone.
    expect(screen.getByText("£1,001")).toBeDefined();
  });

  it("makes net worth the summary's largest figure on a mint card, without verdict words", () => {
    setup();
    const block = screen.getByTestId("checkin-net-worth");
    expect(block.textContent).toBe("Net worth£231,400Up £1,250 on October 2026.");
    // Solid mint in light and the Midnight overlay step from one semantic token, surface.mintCard
    // (coordinator sign-off, 3 Dec 2026): never the page's hero fill (ui-laws: HeroFigure only),
    // not the paler primary.subtle, and no theme override in feature code.
    expect(block.className).toContain("bg_surface.mintCard");
    expect(block.className).not.toContain("primary.subtle");
    expect(block.className).not.toContain("surface.hero");
    expect(block.className.split(" ").some((c) => c.startsWith("dark:"))).toBe(false);
    // Left-aligned with no visible border, as the prototype draws it (r4 section 9).
    expect(block.className).toContain("ta_left");
    expect(block.className).toContain("ai_flex-start");
    expect(block.className).toContain("bd-c_transparent");
    const figure = screen.getByText("£231,400");
    expect(figure.className).toContain("textStyle_numeric.kpi");
    // Every line on surface.mintCard uses text.primary, whose contrast pair is proven in MINT_CARD_PAIRS.
    expect(figure.className).toContain("c_text.primary");
    expect(screen.getByText("Net worth").className).toContain("c_text.primary");
    expect(screen.getByText("Up £1,250 on October 2026.").className).toContain("c_text.primary");
    for (const el of document.querySelectorAll('[class*="textStyle_numeric"]')) {
      if (el !== figure) {
        expect(el.className).not.toContain("numeric.kpi");
      }
    }
  });

  it("uses the same sentence when net worth went down, with no verdict", () => {
    setup({ change: -1250 });
    const text = document.body.textContent ?? "";
    expect(text).toContain("Down £1,250 on October 2026.");
    expect(text).not.toMatch(/well done|great|good news|congrat|!/i);
  });

  it("shows at most 8 changes until Show all", async () => {
    setup({ changed: changes(11) });
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    await userEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(11);
  });

  it("leaves out the list when nothing changed, keeping the net worth line", () => {
    setup({ changed: [], change: 0 });
    expect(screen.queryByRole("heading", { name: "What changed" })).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
    expect(document.body.textContent).not.toMatch(/No balances changed/);
    expect(screen.getByText("The same as October 2026.")).toBeDefined();
    expect(screen.getByText("£231,400")).toBeDefined();
  });

  it("closes with Done and goes back with Change a balance on one row", async () => {
    const { onDone, onChangeBalance } = setup();
    const done = screen.getByRole("button", { name: "Done" });
    const change = screen.getByRole("button", { name: "Change a balance" });
    const actionsRow = done.parentElement;
    expect(actionsRow.className).toContain("flex-d_row");
    expect(actionsRow.className).toContain("jc_space-between");
    await userEvent.click(done);
    await userEvent.click(change);
    expect(onDone).toHaveBeenCalled();
    expect(onChangeBalance).toHaveBeenCalled();
  });

  it("celebrates the check-in, never the amount: the heading names the month only", () => {
    setup();
    const heading = screen.getByRole("heading", { level: 3 });
    expect(heading.textContent).toBe("November is checked in.");
    expect(heading.textContent).not.toMatch(/£|net worth/i);
    // Set 3 Month in brief + the net worth block both state the change.
    expect(screen.getAllByText(/£1,250/)).toHaveLength(2);
  });

  it("shows Month in brief on a paper slip with identical neutral wording whichever way figures moved (N4)", () => {
    setup({ change: 1150, debtsChange: -320, accountsAdded: 1 });
    const brief = screen.getByTestId("checkin-month-in-brief");
    expect(brief.className).toContain("bg_material.paper.fill");
    expect(brief.className).toContain("bd-c_material.paper.edge");
    expect(brief.textContent).toBe(
      "November in briefNet worth changed by +\u2060£1,150. Debts changed by −\u2060£320. One account added.",
    );
  });

  it("uses the same Month in brief sentence when net worth falls and debts rise", () => {
    setup({ change: -1150, debtsChange: 320, accountsAdded: 0 });
    const brief = screen.getByTestId("checkin-month-in-brief");
    expect(brief.textContent).toBe(
      "November in briefNet worth changed by −\u2060£1,150. Debts changed by +\u2060£320. 2 accounts updated.",
    );
  });

  it("asks no questions after the summary and calls no API (wellbeing questions removed, 28 Nov 2026)", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { onDone } = setup();
    // Let any effect that would have loaded the questions run.
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(screen.queryByTestId("wellbeing-questions")).toBeNull();
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByText(/optional questions|feel worse|feel about your money/i)).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    // The last control is still Done, the way onward.
    const buttons = screen.getAllByRole("button");
    expect(buttons.at(-1)?.textContent).toBe("Done");
    await userEvent.click(buttons.at(-1) as HTMLElement);
    expect(onDone).toHaveBeenCalledTimes(1);
    fetchSpy.mockRestore();
  });

  it("keeps the slip and the mint card as plain system-colour boxes in forced colours", () => {
    setup({ change: 1150, debtsChange: -320, accountsAdded: 1 });
    for (const id of ["checkin-month-in-brief", "checkin-net-worth"]) {
      const classes = screen.getByTestId(id).className.split(" ");
      expect(classes).toContain("highContrast:bg_Canvas");
      expect(classes).toContain("highContrast:bd-c_CanvasText");
      expect(classes).toContain("highContrast:c_CanvasText");
    }
  });

  it("lets the picture shrink to the phone sheet's 278px instead of scrolling sideways", () => {
    setup();
    const picture = screen.getByTestId("checkin-summary-scene").parentElement;
    expect(picture.className).toContain("w_min(280px,_100%)");
    expect(picture.className).toContain("[&_>_svg]:min-w_0");
  });
});

const motion = (reduced: boolean) =>
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) =>
    Object.assign(new EventTarget(), {
      matches: query.includes("prefers-reduced-motion: reduce") ? reduced : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }),
  );

const picture = () => screen.getByTestId("checkin-summary-scene").parentElement;

describe("CheckInSummary picture motion", () => {
  afterEach(() => {
    // Unmount first: the picture watches the page's motion attribute.
    cleanup();
    vi.restoreAllMocks();
    document.documentElement.removeAttribute("data-motion");
  });

  it("settles the finished picture once, as the prototype does", () => {
    motion(false);
    setup();
    expect(picture().hasAttribute("data-settle")).toBe(true);
    expect(picture().className).toContain("sceneRise");
  });

  it("keeps the picture still when the device asks for reduced motion", () => {
    motion(true);
    setup();
    expect(picture().hasAttribute("data-settle")).toBe(false);
  });

  it("keeps the picture still when motion is paused in Flump", () => {
    motion(false);
    document.documentElement.setAttribute("data-motion", "reduce");
    setup();
    expect(picture().hasAttribute("data-settle")).toBe(false);
  });
});
