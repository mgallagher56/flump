import { materialGradients } from "@flump/tokens";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { appLookRule } from "../../testing/appLookRules";
import { HeroFigure } from "./HeroFigure";
import { heroFigure } from "./HeroFigure.styles";

const savingsHero = (value: number, saved: boolean) => (
  <HeroFigure figureKey="savings.total" label="Total savings" saved={saved} value={value} />
);
const heroRoot = () => screen.getByTestId("hero-figure");
const figure = () => heroRoot().querySelector("[data-figure='savings.total']");
const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe("HeroFigure", () => {
  it("draws the one hero block with the label and value, and no decoration", () => {
    const { container } = render(<HeroFigure label="Net worth" value={241_000} />);
    const group = screen.getByRole("group", { name: "Net worth" });
    expect(group.getAttribute("data-tone")).toBe("hero");
    expect(group.className).toContain("surface.hero");
    expect(group.className).toContain("text.onHero");
    expect(group.className).toContain("border.hero");
    expect(group.innerHTML).toContain("text.heroFigure");
    // No hero ink, fill or edge in the old deep-teal hero's text.onContrast. The info button's
    // see-through tint mixes it at 28% (owner answer 5), which is not a colour utility.
    expect(group.innerHTML).not.toContain("c_text.onContrast");
    expect(container.textContent).toContain("£241,000");
    expect(container.querySelector('[data-decorative="true"]')).toBeNull();
    expect(container.querySelectorAll('[data-tone="hero"]')).toHaveLength(1);
  });

  it("pairs id and data-testid, hero-figure by default, and takes an id prop", () => {
    const { rerender } = render(<HeroFigure label="Net worth" value={1} />);
    const group = screen.getByRole("group");
    expect(group.id).toBe("hero-figure");
    expect(group.dataset.testid).toBe("hero-figure");
    rerender(<HeroFigure id="debt-hero" label="Debt" value={null} />);
    expect(screen.getByRole("group").id).toBe("debt-hero");
    expect(screen.getByRole("group").dataset.testid).toBe("debt-hero");
  });

  it("sets the value in numeric.hero with tabular numerals", () => {
    const { container } = render(<HeroFigure label="Net worth" value={1234} />);
    expect(container.innerHTML).toContain("textStyle_numeric.hero");
    expect(container.innerHTML).toContain("tabular-nums");
  });

  it("never breaks the figure mid-number, and steps it down at large text (P43)", () => {
    render(<HeroFigure label="Net worth" value={592_700} />);
    const value = screen.getByText("£592,700").closest("p") as HTMLElement;
    expect(value.className).toContain("white-space_nowrap");
    expect(value.className).not.toContain("ov-wrap_anywhere");
    // A container query on the card (rem follows a root font-size change; an em media query
    // does not), so the step also applies when the root text size is doubled (phone sweep 4).
    expect(value.className).toContain(
      "[@container_hero-figure_(min-width:_10.01rem)_and_(max-width:_14rem)]:textStyle_numeric.kpi",
    );
    expect(value.className).toContain(
      "[@container_hero-figure_(max-width:_10rem)]:textStyle_numeric.lg",
    );
    const root = screen.getByRole("group", { name: "Net worth" }).className;
    expect(root).toContain("cq-t_inline-size");
    expect(root).toContain("cq-n_hero-figure");
  });

  it("reads a negative value as minus", () => {
    render(<HeroFigure label="Net worth" value={-1200} />);
    expect(screen.getByText("minus £1,200")).toBeDefined();
  });

  it("shows one delta as an arrow plus text", () => {
    const { container } = render(
      <HeroFigure
        delta={{ direction: "up", text: "+£1,240 this month" }}
        label="Net worth"
        value={1}
      />,
    );
    expect(screen.getByText("+£1,240 this month")).toBeDefined();
    expect(screen.getByText("Up")).toBeDefined();
    expect(container.innerHTML).not.toContain("status.");
  });

  it("shows a sub-line", () => {
    render(
      <HeroFigure label="Left over each month" subline="After bills and saving" value={420} />,
    );
    expect(screen.getByText("After bills and saving")).toBeDefined();
  });

  it("carries no estimate label unless one is passed (saved figures stay estimate-free)", () => {
    const { container } = render(<HeroFigure label="Net worth" value={1} />);
    expect(container.textContent).not.toMatch(/estimate/i);
    expect(container.querySelector("[data-estimate-label]")).toBeNull();
  });

  it("shows the estimate label inside the hero, in the hero ink", () => {
    render(
      <HeroFigure estimateLabel="Unverified estimate" label="Monthly take-home pay" value={2900} />,
    );
    const group = screen.getByRole("group", { name: "Monthly take-home pay" });
    const label = group.querySelector("[data-estimate-label]");
    expect(label?.textContent).toBe("Unverified estimate");
    expect(label?.className).toContain("text.onHero");
    expect(label?.className).not.toContain("status.");
  });

  it("drops the estimate label when the value is unknown", () => {
    const { container } = render(
      <HeroFigure estimateLabel="Unverified estimate" label="Monthly take-home pay" value={null} />,
    );
    expect(container.textContent).not.toContain("Unverified estimate");
  });

  it.each([null, undefined, Number.NaN, ""])(
    "falls back to a plain block with Not set and the prompt for %s",
    (value) => {
      const { container } = render(
        <HeroFigure
          emptyAction={<a href="/accounts">Add an account</a>}
          emptyPrompt="Add your accounts to see your net worth."
          label="Net worth"
          value={value}
        />,
      );
      expect(container.querySelector('[data-tone="hero"]')).toBeNull();
      expect(container.innerHTML).not.toContain("surface.hero");
      expect(container.querySelector('[data-decorative="true"]')).toBeNull();
      const notSet = screen.getByText("Not set");
      expect(notSet.className).toContain("textStyle_numeric.unset");
      expect(notSet.className).toContain("text.muted");
      expect(screen.getByText("Add your accounts to see your net worth.")).toBeDefined();
      expect(screen.getByRole("link", { name: "Add an account" })).toBeDefined();
    },
  );

  it("renders a real zero as £0 in the hero", () => {
    const { container } = render(<HeroFigure label="Net worth" value={0} />);
    expect(container.textContent).toContain("£0");
    expect(container.querySelector('[data-tone="hero"]')).not.toBeNull();
  });

  it("uses no inline styles", () => {
    const { container } = render(<HeroFigure label="Net worth" value={1} />);
    expect(container.querySelector("[style]")).toBeNull();
  });

  it("explains the figure in an InfoTip beside the label, named by the label", () => {
    render(
      <HeroFigure
        explain="What you own minus your debts, from your saved balances."
        label="Net worth"
        value={241_000}
      />,
    );
    // The group keeps its plain label; the tip is a separate button.
    expect(screen.getByRole("group", { name: "Net worth" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "About Net worth" }));
    expect(
      screen.getByText("What you own minus your debts, from your saved balances."),
    ).toBeDefined();
  });

  it("opens the page's own workings from the info button with explainOpens, in place of a tip", () => {
    let opened = 0;
    render(
      <HeroFigure
        explain="Not shown: explainOpens wins."
        explainOpens={{ label: "How the estimate is worked out", onOpen: () => (opened += 1) }}
        label="Estimated bill"
        value={1200}
      />,
    );
    const button = screen.getByRole("button", { name: "How the estimate is worked out" });
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    expect(button.closest("[data-hero-corner]")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "About Estimated bill" })).toBeNull();
    fireEvent.click(button);
    expect(opened).toBe(1);
    expect(screen.queryByText("Not shown: explainOpens wins.")).toBeNull();
  });

  it("shows no InfoTip without explain", () => {
    render(<HeroFigure label="Net worth" value={1} />);
    expect(screen.queryByRole("button", { name: "About Net worth" })).toBeNull();
  });

  it("uses system colours under forced colours", () => {
    render(<HeroFigure label="Net worth" value={1} />);
    const group = screen.getByRole("group", { name: "Net worth" });
    expect(group.className).toContain("highContrast:bg-c_Canvas");
    expect(group.className).toContain("highContrast:c_CanvasText");
  });
});

describe("HeroFigure with an aside", () => {
  const aside = <span data-testid="aside">Bars</span>;

  it("draws the aside after the figure, in its own slot beside the content", () => {
    render(<HeroFigure aside={aside} label="Net worth" value={1000} />);
    const group = screen.getByRole("group", { name: "Net worth" });
    const drawn = screen.getByTestId("aside");
    // The figure comes first in reading order, then the aside.
    expect(group.textContent).toBe("Net worth£1,000Bars");
    // Side by side only from a 30rem card; stacked under the figure below it.
    const body = drawn.parentElement?.parentElement;
    expect(body?.className).toContain("flex-d_column");
    expect(body?.className).toContain("[@container_hero-figure_(min-width:_30rem)]:flex-d_row");
  });

  it("pads every side alike, so the info button sits in the corner, with or without an aside", () => {
    render(
      <>
        <HeroFigure label="Net worth" value={1000} />
        <HeroFigure aside={<span>Trend</span>} label="Money left" value={200} />
      </>,
    );
    for (const name of ["Net worth", "Money left"]) {
      const group = screen.getByRole("group", { name });
      expect(group.className).toContain("md:p_6");
      expect(group.className).not.toMatch(/(^|\s|:)pe_/);
      expect(group.children[0]?.className).not.toMatch(/(^|\s|:)me_/);
    }
  });

  it("keeps the old structure without an aside", () => {
    render(<HeroFigure label="Net worth" value={1000} />);
    const group = screen.getByRole("group", { name: "Net worth" });
    // The label row first, then the figure's column.
    expect(group.children[1]?.className).toContain("flex-d_column");
    expect(group.children[1]?.className).not.toContain("min-width:_30rem");
  });

  it("lays a card link over the whole card, under the corner controls and the aside", () => {
    render(
      <HeroFigure
        aside={aside}
        cardLink={<a href="/history">Net worth history</a>}
        explain="How it is worked out."
        label="Net worth"
        value={1000}
      />,
    );
    const link = screen.getByRole("link", { name: "Net worth history" });
    expect(link.getAttribute("href")).toBe("/history");
    expect(link.parentElement?.getAttribute("data-hero-card-link")).toBe("");
    const raw = heroFigure.raw();
    // The link's ::after covers the card; the corner and the aside sit above it.
    expect(raw.cardLink?.["& > a"]?._after).toMatchObject({ position: "absolute", inset: "0" });
    expect(raw.corner?.zIndex).toBe(1);
    expect(raw.aside?.zIndex).toBe(1);
    // The card draws the focus ring while the link has keyboard focus.
    expect(raw.root?.["&:has([data-hero-card-link] a:focus-visible)"]).toMatchObject({
      outlineStyle: "solid",
    });
    // The info button still works on its own.
    expect(screen.getByRole("button", { name: /Net worth/ })).toBeDefined();
  });

  it("draws no card link when the value is unknown", () => {
    render(<HeroFigure cardLink={<a href="/history">History</a>} label="Net worth" value={null} />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("puts the info button in the card's top right corner, label on the left (H7)", () => {
    render(
      <HeroFigure
        aside={aside}
        cornerActions={<button type="button">Edit</button>}
        explain="How it is worked out."
        label="Net worth"
        value={1000}
      />,
    );
    const group = screen.getByRole("group", { name: "Net worth" });
    // The label row is the card's first row, across the whole card even beside the aside.
    const row = group.firstElementChild;
    expect(row?.firstElementChild?.textContent).toBe("Net worth");
    const corner = row?.lastElementChild;
    expect(corner?.getAttribute("data-hero-corner")).toBe("");
    // The corner's own controls first, the info button last, in the corner.
    const buttons = Array.from(corner?.querySelectorAll("button") ?? []);
    expect(buttons).toHaveLength(2);
    expect(buttons[0]?.textContent).toBe("Edit");
    expect(buttons[1]?.getAttribute("aria-haspopup")).not.toBeNull();
    expect(heroFigure.raw().corner?.marginInlineStart).toBe("auto");
    expect(screen.getByTestId("aside").closest("[data-hero-corner]")).toBeNull();
  });

  it("sets the info button's glyph on a soft see-through tint, not the stamp disc (owner answer 5)", () => {
    render(
      <HeroFigure
        aside={aside}
        cornerActions={<button type="button">Edit</button>}
        explain="How it is worked out."
        label="Net worth"
        value={1000}
      />,
    );
    const group = screen.getByRole("group", { name: "Net worth" });
    const info = group.querySelector("[data-hero-info]");
    // The info button alone is in the tinted box; the card's other corner controls are not.
    expect(info?.querySelectorAll("button")).toHaveLength(1);
    expect(info?.querySelector("button")?.getAttribute("aria-haspopup")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Edit" }).closest("[data-hero-info]")).toBeNull();

    const TINT = "& [data-hero-info] button > svg";
    const HOVER = "& [data-hero-info] button:is(:hover, [data-hover]) > svg";
    // Off-white at 28% (40% on hover), an edge of the icon ink at 25%, and no stamp shadow.
    expect(heroFigure.raw({ tone: "hero" }).labelRow).toMatchObject({
      [TINT]: {
        background: "color-mix(in srgb, token(colors.text.onContrast) 28%, transparent)",
        borderColor: "color-mix(in srgb, token(colors.text.onHero) 25%, transparent)",
        borderWidth: "1px",
        borderStyle: "solid",
        borderRadius: "full",
        boxShadow: "none",
      },
      [HOVER]: {
        background: "color-mix(in srgb, token(colors.text.onContrast) 40%, transparent)",
      },
    });
    // The plain (unknown) card keeps the ordinary trigger: no tint there.
    expect(heroFigure.raw({ tone: "plain" }).labelRow).not.toHaveProperty([TINT]);
  });

  it("drops the aside when the value is unknown", () => {
    render(<HeroFigure aside={aside} label="Net worth" value={null} />);
    expect(screen.queryByTestId("aside")).toBeNull();
    expect(screen.getByText("Not set")).toBeDefined();
  });
});

describe("HeroFigure with a worded value", () => {
  it("shows a value given as text as it is, in the hero, not as Not set", () => {
    render(<HeroFigure id="hf" label="Breathing room" value="About 4 months" />);
    expect(screen.getByText("About 4 months")).toBeDefined();
    expect(screen.queryByText("Not set")).toBeNull();
  });
});

describe("HeroFigure surface (G1; app redesign 2.3)", () => {
  type Style = Record<string, any>;
  const root = (tone: "hero" | "plain") => (heroFigure.raw({ tone }) as { root: Style }).root;

  it("marks the hero with the figure grain and the unknown card with the standard grain", () => {
    const { rerender } = render(<HeroFigure label="Net worth" value={241_000} />);
    expect(screen.getByRole("group", { name: "Net worth" }).getAttribute("data-grain")).toBe(
      "figure",
    );
    rerender(<HeroFigure label="Net worth" value={null} />);
    expect(screen.getByRole("group", { name: "Net worth" }).getAttribute("data-grain")).toBe(
      "standard",
    );
  });

  it("keeps the marketing look outside the web app: 16px, flat fill, the card shadow", () => {
    const base = (heroFigure.raw({ tone: "plain" }) as { root: Style }).root;
    expect(base.borderRadius).toBe("card");
    expect(base.backgroundColor).toBe("surface.card");
    expect(base.boxShadow).toBe("card");
    expect(base.backgroundImage).toBeUndefined();
    const hero = (heroFigure.raw({ tone: "hero" }) as { root: Style }).root;
    expect(hero.borderRadius).toBe("card");
    expect(hero.backgroundImage).toBeUndefined();
    expect(hero.boxShadow).toBeUndefined();
  });

  const APP = ':where([data-look="app"]) div[data-hero-figure]';
  const DARK =
    ':where([data-look="app"].dark, [data-look="app"] .dark, [data-look="app"][data-theme="dark"], [data-look="app"] [data-theme="dark"]) div:is(';

  it("the hero is 24px with lit corners, the figure tile and the primary glow", () => {
    render(<HeroFigure label="Net worth" value={241_000} />);
    expect(screen.getByRole("group", { name: "Net worth" }).hasAttribute("data-hero-figure")).toBe(
      true,
    );
    expect(appLookRule(`${APP}:where([data-tone="hero"]) {`)).toEqual({
      "background-image": "var(--grain-figure, none), var(--gradients-hero)",
      "border-radius": "var(--radii-tray)",
      "box-shadow": "var(--shadows-hero-glow)",
    });
    expect(materialGradients.hero.value.base).toBe(
      "radial-gradient(120% 160% at 0% 0%, color-mix(in oklab, {colors.surface.card} 30%, transparent), transparent 55%), radial-gradient(90% 140% at 100% 100%, color-mix(in oklab, {colors.primary} 10%, transparent), transparent 60%)",
    );
    expect(materialGradients.hero.value._dark).toBe(
      "radial-gradient(120% 160% at 0% 0%, color-mix(in oklab, {colors.primary} 12%, transparent), transparent 55%), linear-gradient(160deg, color-mix(in oklab, {colors.text.onContrast} 2%, transparent), transparent 50%)",
    );
    // Forced colours keep the system pair and drop every layer; print drops the layers.
    expect(root("hero")._highContrast.backgroundColor).toBe("Canvas");
    for (const media of ["@media (forced-colors: active)", "@media print"]) {
      expect(appLookRule(`${APP},`, media)).toEqual({ "background-image": "none" });
    }
  });

  it("the unknown card is the standard figure-and-control card, lifted in Midnight", () => {
    expect(appLookRule(`${APP}:where(:not([data-tone])) {`)).toEqual({
      "background-image": "var(--grain-standard, none), var(--gradients-sheen)",
      "border-radius": "var(--radii-panel)",
      "box-shadow": "var(--shadows-depth)",
      "--colors-text-secondary": "var(--colors-text-on-card-secondary)",
    });
    expect(appLookRule(`${DARK}[data-kpi-card], [data-hero-figure]:not([data-tone])) {`)).toEqual({
      "background-color": "var(--colors-surface-overlay)",
    });
  });

  it("renders FigureWorking with paired id, hero-ink labelRow rule, and unchanged HeroFigure labelRow minHeight", () => {
    const rawHero = heroFigure.raw({ tone: "hero" }) as { labelRow: Style };
    expect(rawHero.labelRow.minHeight).toBeUndefined();
    expect(rawHero.labelRow["& button[aria-haspopup]:not([data-state='open'])"]).toEqual({
      color: "text.onHero",
    });

    render(
      <HeroFigure
        explain="Fallback text"
        id="accounts-net-worth"
        label="Net worth"
        value={641_700}
        working={{
          kind: "sum",
          figureLabel: "net worth",
          parts: [
            { labelKey: "own", label: "what you own", sign: "+", amount: 952_650 },
            { labelKey: "owe", label: "what you owe", sign: "-", amount: 310_950 },
          ],
          total: 641_700,
        }}
      />,
    );
    const btn = screen.getByRole("button", { name: "How net worth is worked out" });
    expect(btn.getAttribute("aria-haspopup")).toBe("dialog");
    expect(btn.getAttribute("data-state")).toBe("closed");
    expect(btn.getAttribute("data-working-id")).toBe("accounts-net-worth-working");
    expect(screen.queryByRole("button", { name: "About Net worth" })).toBeNull();
    fireEvent.click(btn);
    expect(screen.getByRole("dialog", { name: "How this is worked out" }).textContent).toContain(
      "£641,700",
    );
    expect(screen.getByTestId("accounts-net-worth-working").textContent).toContain("£641,700");
  });

  it("names the working by the figure when workingId is given", () => {
    render(
      <HeroFigure
        label="Total savings"
        value={21_000}
        working={{
          kind: "sum",
          figureLabel: "total savings",
          parts: [{ labelKey: "a", label: "Saver", sign: "+", amount: 21_000 }],
          total: 21_000,
        }}
        workingId="savings-total-working"
      />,
    );
    const btn = screen.getByRole("button", { name: "How total savings is worked out" });
    expect(btn.getAttribute("data-working-id")).toBe("savings-total-working");
    expect(btn.id).toBe("savings-total-working-trigger");
  });

  describe("a saved figure that changes", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("arrives still, then swaps to the new figure behind one wash", () => {
      const { rerender } = render(savingsHero(500, true));
      expect(heroRoot().hasAttribute("data-wash")).toBe(false);
      rerender(savingsHero(750, true));
      expect(figure()?.hasAttribute("data-out")).toBe(true);
      wait(120);
      expect(figure()?.textContent).toBe("£750");
      expect(heroRoot().hasAttribute("data-wash")).toBe(true);
      wait(900);
      expect(heroRoot().hasAttribute("data-wash")).toBe(false);
    });

    it("a calculator's answer changes at once, with no wash", () => {
      const { rerender } = render(savingsHero(500, false));
      rerender(savingsHero(750, false));
      expect(figure()?.textContent).toBe("£750");
      wait(120);
      expect(heroRoot().hasAttribute("data-wash")).toBe(false);
    });
  });
});

const working = (figureLabel: string, total: number) => ({
  kind: "sum" as const,
  figureLabel,
  parts: [{ labelKey: "a", label: "one part", sign: "+" as const, amount: total }],
  total,
});

const frame = (value: ReactNode) => <span data-testid="frame">{value}</span>;

describe("HeroFigure changeBeside", () => {
  it("says the change after the figure and before the line under both", () => {
    render(
      <HeroFigure
        changeBeside={{ direction: "down", text: "£3,000" }}
        label="Net worth"
        subline="Change from October to November."
        value={123_514}
      />,
    );
    expect(screen.getByTestId("hero-figure").textContent).toBe(
      "Net worth£123,514Down£3,000Change from October to November.",
    );
  });

  it("gives the figure and its change a working each, the change's named after its element", () => {
    render(
      <HeroFigure
        changeBeside={{ direction: "up", text: "£3,000" }}
        changeWorking={working("net worth change", 3000)}
        label="Net worth"
        value={123_514}
        working={working("net worth", 123_514)}
      />,
    );
    const change = screen.getByRole("button", { name: "How net worth change is worked out" });
    expect(change.dataset.workingId).toBe("hero-figure-change-working");
    expect(screen.getByTestId("hero-figure-change").textContent).toBe("Up£3,000");
    expect(screen.getByRole("button", { name: "How net worth is worked out" })).toBeDefined();
  });
});

describe("HeroFigure frameValue", () => {
  it("wraps the drawn figure, and nothing when there is none", () => {
    const { rerender } = render(
      <HeroFigure frameValue={frame} label="Net worth" value={241_000} />,
    );
    expect(screen.getByTestId("frame").textContent).toContain("£241,000");
    rerender(<HeroFigure frameValue={frame} label="Net worth" value={null} />);
    expect(screen.queryByTestId("frame")).toBeNull();
  });
});
