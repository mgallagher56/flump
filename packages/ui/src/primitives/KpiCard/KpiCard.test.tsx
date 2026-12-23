import { materialGradients } from "@flump/tokens";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { appLookRule } from "../../testing/appLookRules";

const DARK =
  ':where([data-look="app"].dark, [data-look="app"] .dark, [data-look="app"][data-theme="dark"], [data-look="app"] [data-theme="dark"])';

import { deltaTone, isKpiCardUnset, KpiCard } from "./KpiCard";
import { kpiCardContainer, kpiCorner, kpiHeroValue, kpiLabel, kpiSubtext } from "./KpiCard.styles";

describe("KpiCard Primitive", () => {
  it("renders label, value, and delta badge", () => {
    render(
      <KpiCard
        deltaText="+12% YoY"
        deltaVariant="positive"
        label="Total S&S ISA Balance"
        subtext="Max capacity: £20,000 / tax year"
        value="£42,850"
      />,
    );
    expect(screen.getByText("Total S&S ISA Balance")).toBeDefined();
    expect(screen.getByText("£42,850")).toBeDefined();
    expect(screen.getByText("+12% YoY")).toBeDefined();
  });

  it("renders Not set for null and undefined values, never a zero", () => {
    const { container, rerender } = render(<KpiCard label="Net worth" value={null} />);
    expect(screen.getByText("Not set")).toBeDefined();
    expect(container.textContent).not.toContain("0");
    rerender(<KpiCard label="Net worth" />);
    expect(screen.getByText("Not set")).toBeDefined();
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY])("treats numeric %s as empty", (value) => {
    render(<KpiCard label="Net worth" value={value} />);
    expect(screen.getByText("Not set")).toBeDefined();
  });

  it("keeps an empty string as given", () => {
    render(<KpiCard label="Net worth" value="" />);
    expect(screen.queryByText("Not set")).toBeNull();
  });

  it("sets Not set smaller and lighter than a value (numeric.unset, muted)", () => {
    render(<KpiCard label="Net worth" value={null} />);
    const notSet = screen.getByText("Not set");
    expect(notSet.className).toContain("textStyle_numeric.unset");
    expect(notSet.className).toContain("text.muted");
    expect(notSet.className).not.toContain("numeric.kpi");
  });

  it("marks an unset card for KpiStrip, and honours the unset override", () => {
    const { container, rerender } = render(<KpiCard label="Rate" value={null} />);
    expect(container.firstElementChild?.getAttribute("data-unset")).toBe("true");
    rerender(<KpiCard label="Rate" value="4.5%" />);
    expect(container.firstElementChild?.hasAttribute("data-unset")).toBe(false);
    rerender(<KpiCard label="Rate" loading value={null} />);
    expect(container.firstElementChild?.hasAttribute("data-unset")).toBe(false);
    rerender(<KpiCard label="Rate" unset value="Unknown" />);
    expect(container.firstElementChild?.getAttribute("data-unset")).toBe("true");
  });

  it("keeps the value in its own row, with the badge below it", () => {
    render(<KpiCard deltaText="+2%" label="Savings" value="£4,000" />);
    const valueRow = screen.getByText("£4,000").closest("[data-kpi-value-box]")?.parentElement;
    expect(valueRow?.textContent).toBe("£4,000");
    expect(valueRow?.nextElementSibling?.textContent).toBe("+2%");
  });

  it("makes the value box, not the card, the size container, so a strip's subgrid holds", () => {
    // A size container cannot be a subgrid: with the card as the container the strip's shared
    // rows were lost and a label wrapped at 200% text ran over the figure (phone sweep 4).
    const { container } = render(<KpiCard label="Left over each month" value={420} />);
    const card = container.firstElementChild as HTMLElement;
    expect(card.className).not.toContain("cq-t_");
    const box = card.querySelector("[data-kpi-value-box]") as HTMLElement;
    expect(box.className).toContain("cq-t_inline-size");
    expect(box.querySelector("[data-kpi-value]")?.textContent).toBe("£420");
  });

  it("renders without a caption", () => {
    const { container } = render(<KpiCard label="Savings" value="£4,000" />);
    expect(container.innerHTML).not.toContain("textStyle_body.sm");
  });

  it("renders a real zero value as given", () => {
    render(<KpiCard label="Debt" value="£0" />);
    expect(screen.getByText("£0")).toBeDefined();
    expect(screen.queryByText("Not set")).toBeNull();
  });

  it("shows the empty action and a custom not set label", () => {
    render(
      <KpiCard
        emptyAction={<button type="button">Add balance</button>}
        label="Savings"
        notSetLabel="Not provided"
        value={undefined}
      />,
    );
    expect(screen.getByText("Not provided")).toBeDefined();
    expect(screen.getByRole("button", { name: "Add balance" })).toBeDefined();
  });

  it("marks the card busy and hides the value while loading", () => {
    const { container } = render(<KpiCard label="Net worth" loading value="£1,000" />);
    expect(container.firstElementChild?.getAttribute("aria-busy")).toBe("true");
    expect(screen.queryByText("£1,000")).toBeNull();
    expect(screen.queryByText("Not set")).toBeNull();
    expect(screen.getByText("Loading")).toBeDefined();
  });

  it("renders the delta as an arrow plus text, not colour alone", () => {
    const { container } = render(
      <KpiCard delta={{ direction: "up", text: "+£240/mo" }} label="Savings" value="£4,000" />,
    );
    expect(screen.getByText("+£240/mo")).toBeDefined();
    expect(screen.getByText("Up")).toBeDefined();
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("applies the liability polarity rule", () => {
    expect(deltaTone("down", "liability")).toBe("positive");
    expect(deltaTone("up", "liability")).toBe("danger");
    expect(deltaTone("up", "asset")).toBe("positive");
    expect(deltaTone("down")).toBe("danger");
    expect(deltaTone("flat", "liability")).toBe("neutral");
  });

  it("describes a falling liability as Down with positive styling", () => {
    const { container } = render(
      <KpiCard
        delta={{ direction: "down", text: "-£240", polarity: "liability" }}
        label="Mortgage"
        value="£180,000"
      />,
    );
    expect(screen.getByText("Down")).toBeDefined();
    expect(container.innerHTML).toContain("status.positive");
  });

  it("uses no inline styles", () => {
    const { container } = render(
      <KpiCard delta={{ direction: "flat", text: "No change" }} label="Savings" value="£1" />,
    );
    expect(container.querySelector("[style]")).toBeNull();
  });
  it("paints the hero tone only when the value is known", () => {
    const { container, rerender } = render(<KpiCard label="Net worth" tone="hero" value="£1" />);
    expect(container.querySelector('[data-tone="hero"]')).not.toBeNull();
    expect(container.innerHTML).toContain("surface.hero");
    expect(container.innerHTML).toContain("text.onHero");
    expect(container.innerHTML).toContain("text.heroFigure");
    // No text in the old charcoal hero's ink (the Midnight sheen mixes that colour into a
    // gradient, which is not text, so only colour classes count).
    expect(container.innerHTML).not.toContain("c_text.onContrast");
    rerender(<KpiCard label="Net worth" tone="hero" value={null} />);
    expect(container.querySelector('[data-tone="hero"]')).toBeNull();
    rerender(<KpiCard label="Net worth" loading tone="hero" value="£1" />);
    expect(container.querySelector('[data-tone="hero"]')).toBeNull();
  });

  it("renders a numeric value through Money with en-GB formatting", () => {
    const { container } = render(<KpiCard label="Net worth" value={1_234_567} />);
    expect(container.textContent).toContain("£1,234,567");
  });

  it("reads a negative numeric value as minus for screen readers", () => {
    render(<KpiCard label="Net worth" value={-1234} />);
    expect(screen.getByText("minus £1,234")).toBeDefined();
  });

  it("renders a real numeric zero as £0, not Not set", () => {
    const { container } = render(<KpiCard label="Debt" value={0} />);
    expect(container.textContent).toContain("£0");
    expect(screen.queryByText("Not set")).toBeNull();
  });

  it("supports compact valueFormat", () => {
    const { container } = render(
      <KpiCard label="Pot" value={97_800} valueFormat={{ compact: true }} />,
    );
    expect(container.textContent).toContain("£97.8k");
  });
});

describe("KpiCard value size (R2-2)", () => {
  it("uses one value class for a number, a date string and a node", () => {
    const { container } = render(
      <>
        <KpiCard label="Payment" value={305} />
        <KpiCard label="Date" value="December 2029" />
        <KpiCard label="Count" value={<span>3</span>} />
      </>,
    );
    const values = [...container.querySelectorAll("[data-kpi-value]")];
    expect(values).toHaveLength(3);
    expect(new Set(values.map((v) => v.className)).size).toBe(1);
    expect(values[0]?.className).toContain("textStyle_numeric.kpi");
  });

  it("keeps tabular numerals on the figure only, not on label text or a word (P42)", () => {
    const { container } = render(
      <>
        <KpiCard label="Debt-free date" value="March 2031" />
        <KpiCard label="Repayment type" value="Interest-only" />
      </>,
    );
    const labels = [...container.querySelectorAll("[data-kpi-eyebrow] > span")];
    for (const label of labels) {
      expect(label.className).toContain("fv-num_normal");
    }
    const [date, word] = [...container.querySelectorAll("[data-kpi-value]")];
    // A date is a figure: it keeps tabular numerals and no override.
    expect(date?.className).toContain("fv-num_tabular-nums");
    expect(date?.className).not.toContain("fv-num_normal");
    // A word has no digits, so its hyphen keeps normal spacing.
    expect(word?.className).toContain("fv-num_normal");
  });

  it("puts everything under the value in one foot slot, so a strip can align rows (P21)", () => {
    const { container } = render(
      <KpiCard deltaText="+2%" label="Savings" subtext="Since last month" value={4000} />,
    );
    const card = container.querySelector("[data-kpi-card]") as HTMLElement;
    // Label row, value row, foot: three items, whatever the card holds.
    expect(card.children).toHaveLength(3);
    const foot = card.querySelector("[data-kpi-foot]") as HTMLElement;
    expect(foot.textContent).toBe("+2%Since last month");
    const bare = render(<KpiCard label="Savings" value={4000} />).container;
    expect(bare.querySelector("[data-kpi-foot]")).toBeNull();
  });

  it("uses the 2xl figure on a phone in a full-width card, as in two-up cards (P22)", () => {
    const { container } = render(<KpiCard label="Take-home pay" value={2400} />);
    const value = container.querySelector("[data-kpi-value]") as HTMLElement;
    // Two-up phone cards (7 to 14rem wide) already use 2xl; a wider card on a phone matches.
    expect(value.className).toContain(
      "[@media_screen_and_(max-width:_39.99em)]:[@container_(min-width:_14.01rem)]:fs_2xl",
    );
  });

  it("lets a long text value wrap at words, and never splits a money figure", () => {
    const { container } = render(<KpiCard label="Date" value="December 2029" />);
    expect(container.querySelector("[data-kpi-value]")?.className).toContain("ov-wrap_break-word");
    const money = render(<KpiCard label="Total" value={1_234_567} />).container;
    expect(money.querySelector("[data-kpi-value] > *")?.className).toContain("white-space_nowrap");
  });

  it("explains a computed figure in an InfoTip named by the label", () => {
    render(
      <KpiCard
        explain="Your saved cash divided by what you spend each month."
        label="Months of cover"
        value="7 months"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "About Months of cover" }));
    expect(screen.getByText("Your saved cash divided by what you spend each month.")).toBeDefined();
  });

  it("puts the info button in the top right corner, after the badge, label on the left (H7)", () => {
    const { container } = render(
      <KpiCard
        action={<span>Estimate</span>}
        explain="How it is worked out."
        label="Tax due"
        value={3200}
      />,
    );
    const row = container.querySelector("[data-kpi-eyebrow]");
    expect(row?.firstElementChild?.textContent).toBe("Tax due");
    expect(row?.firstElementChild?.querySelector("button")).toBeNull();
    const corner = row?.lastElementChild;
    expect(corner?.getAttribute("data-kpi-corner")).toBe("");
    expect(corner?.firstElementChild?.textContent).toBe("Estimate");
    expect(corner?.lastElementChild?.getAttribute("aria-label")).toBe("About Tax due");
  });

  it("keeps one label row height with or without an InfoTip or a badge (R2-8)", () => {
    const combos = [
      {},
      { explain: "How it is worked out." },
      { action: <span>Estimate</span> },
      { explain: "How it is worked out.", action: <span>Estimate</span> },
    ];
    const rowClasses = combos.map((extra) => {
      const { container, unmount } = render(<KpiCard label="Tax due" value={3200} {...extra} />);
      const row = container.querySelector("[data-kpi-eyebrow]") as HTMLElement;
      const label = row.firstElementChild as HTMLElement;
      // The row and the label are held at the InfoTip trigger's height (24px).
      expect(row.className).toContain("min-h_6");
      expect(label.className).toContain("min-h_6");
      expect(label.className).toContain("ai_center");
      // A badge sits in a fixed-height slot, so it cannot make the row taller.
      if ("action" in extra) {
        const slot = row.lastElementChild as HTMLElement;
        expect(slot.className).toContain("h_6");
        expect(slot.textContent).toBe("Estimate");
      }
      const classes = `${row.className}|${label.className}`;
      unmount();
      return classes;
    });
    expect(new Set(rowClasses).size).toBe(1);
  });

  it("reads its not-set label when unset is true, even with a value", () => {
    render(<KpiCard label="National Insurance" notSetLabel="None" unset value={0} />);
    expect(screen.getByText("None")).toBeDefined();
    expect(screen.queryByText("£0")).toBeNull();
  });
});

describe("KpiCard unset and empty states", () => {
  it.each([
    [undefined, true],
    [Number.NaN, true],
    [0, false],
  ])("isKpiCardUnset reads %s as unset: %s", (value, expected) => {
    expect(isKpiCardUnset({ value })).toBe(expected);
  });

  it("does not show the empty action when a value is known", () => {
    render(
      <KpiCard
        emptyAction={<button type="button">Add balance</button>}
        label="Savings"
        value={1200}
      />,
    );
    expect(screen.queryByRole("button", { name: "Add balance" })).toBeNull();
  });

  it("is not marked busy when not loading", () => {
    const { container } = render(<KpiCard label="Net worth" value="£1,000" />);
    expect(container.firstElementChild?.hasAttribute("aria-busy")).toBe(false);
  });
});

describe("KpiCard surface (G1; app redesign 2.2, 2.3, 6)", () => {
  type Style = Record<string, any>;

  it("draws the figure grain on every KPI card, the hero included", () => {
    const { container } = render(
      <>
        <KpiCard label="Saved" value={1200} />
        <KpiCard label="Net worth" tone="hero" value={5000} />
      </>,
    );
    const cards = Array.from(container.querySelectorAll("[data-kpi-card]"));
    expect(cards.map((c) => c.getAttribute("data-grain"))).toEqual(["figure", "figure"]);
  });

  it("keeps the marketing card outside the web app: 16px, the card colour and shadow", () => {
    const style = kpiCardContainer.raw({}) as Style;
    expect(style.borderRadius).toBe("card");
    expect(style.backgroundColor).toBe("surface.card");
    expect(style.boxShadow).toBe("card");
    expect(style.backgroundImage).toBeUndefined();
  });

  const APP = ':where([data-look="app"]) div[data-kpi-card]';

  it("is the figure card: 20px, Midnight overlay, figure tile over the sheen, medium depth", () => {
    expect(appLookRule(`${APP} {`)).toEqual({
      "background-image": "var(--grain-figure, none), var(--gradients-sheen)",
      "--colors-text-secondary": "var(--colors-text-on-card-secondary)",
      "border-radius": "var(--radii-panel)",
      "box-shadow": "var(--shadows-depth)",
    });
    expect(appLookRule(`${DARK} div:is([data-kpi-card]`)).toEqual({
      "background-color": "var(--colors-surface-overlay)",
    });
    expect(materialGradients.sheen.value.base).toContain("{colors.text.onContrast} 5%");
    expect(materialGradients.sheen.value._dark).toContain("{colors.text.onContrast} 2%");
    for (const media of ["@media (forced-colors: active)", "@media print"]) {
      expect(appLookRule(`${APP},`, media)).toEqual({ "background-image": "none" });
    }
  });

  it("the hero KPI is the hero block: 24px, lit corners, the primary glow", () => {
    expect((kpiCardContainer.raw({ tone: "hero" }) as Style).backgroundColor).toBe("surface.hero");
    expect(appLookRule(`${APP}:where([data-tone="hero"]) {`)).toEqual({
      "background-image": "var(--grain-figure, none), var(--gradients-hero)",
      "border-radius": "var(--radii-tray)",
      "box-shadow": "var(--shadows-hero-glow)",
    });
    expect(materialGradients.hero.value.base).toBe(
      "radial-gradient(120% 160% at 0% 0%, color-mix(in oklab, {colors.surface.card} 30%, transparent), transparent 55%), radial-gradient(90% 140% at 100% 100%, color-mix(in oklab, {colors.primary} 10%, transparent), transparent 60%)",
    );
  });

  it("lifts the eyebrow and foot text in Midnight in the web app; muted otherwise", () => {
    render(<KpiCard label="Saved" subtext="This month" value={1200} />);
    expect(screen.getByText("Saved").closest("[data-kpi-label]")).not.toBeNull();
    expect(screen.getByText("This month").closest("[data-kpi-subtext]")).not.toBeNull();
    for (const recipe of [kpiLabel, kpiSubtext]) {
      expect((recipe.raw({}) as Style).color).toBe("text.muted");
      expect((recipe.raw({ tone: "hero" }) as Style).color).toBe("text.onHero");
    }
    expect(appLookRule(`${DARK} :is(span[data-kpi-label], div[data-kpi-subtext])`)).toEqual({
      color: "var(--colors-text-on-card-secondary)",
    });
  });

  it("renders FigureWorking with paired id when known, takes precedence over explain, and hides when empty", () => {
    const sampleWorking = {
      kind: "sum" as const,
      figureLabel: "money in each month",
      parts: [{ labelKey: "salary", label: "Salary", sign: "+" as const, amount: 4000 }],
      total: 4000,
      resultLabel: "money in each month",
    };
    const { rerender } = render(
      <KpiCard
        explain="Fallback text"
        id="budget-money-in"
        label="Money in each month"
        value={4000}
        working={sampleWorking}
      />,
    );
    const card = screen.getByTestId("budget-money-in");
    expect(card.id).toBe("budget-money-in");
    const btn = screen.getByRole("button", { name: "How money in each month is worked out" });
    expect(btn.getAttribute("data-working-id")).toBe("budget-money-in-working");
    expect(screen.queryByRole("button", { name: "About Money in each month" })).toBeNull();
    fireEvent.click(btn);
    expect(screen.getByTestId("budget-money-in-working").textContent).toContain("£4,000");

    rerender(
      <KpiCard
        id="budget-money-in"
        label="Money in each month"
        value={null}
        working={sampleWorking}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "How money in each month is worked out" }),
    ).toBeNull();
  });
});

const valueClass = (container: HTMLElement) =>
  container.querySelector("[data-kpi-value]")?.className;

const card = (tone: "hero" | "default") =>
  render(<KpiCard action="Edit" label="Net worth" subtext="Today" tone={tone} value={1200} />)
    .container;

const part = (root: HTMLElement, name: string) =>
  root.querySelector(`[data-kpi-${name}]`)?.className;

const money = (root: HTMLElement) =>
  root.querySelector("[data-kpi-value]")?.firstElementChild?.className;

describe("KpiCard, how each part is drawn", () => {
  it.each(["£0", "£9", "£45"])("draws %s as a figure, not as words", (value) => {
    const { container } = render(<KpiCard label="Debt" value={value} />);
    expect(valueClass(container)).toBe(kpiHeroValue({ tone: "default", word: false }));
  });

  it("draws a value with no digit as words", () => {
    const { container } = render(<KpiCard label="Debt" value="None" />);
    expect(valueClass(container)).toBe(kpiHeroValue({ tone: "default", word: true }));
  });

  it("draws a figure that cannot be worked out as not set, like one that is missing", () => {
    const { container, rerender } = render(<KpiCard label="Net worth" value={Number.NaN} />);
    expect(container.querySelector("[data-unknown]")?.textContent).toBe("Not set");
    expect(container.querySelector("[data-kpi-value]")).toBeNull();
    rerender(<KpiCard label="Net worth" value={null} />);
    expect(container.querySelector("[data-unknown]")?.textContent).toBe("Not set");
  });

  it("has no corner without an action or an explanation", () => {
    const { container } = render(<KpiCard label="Savings" value="£4,000" />);
    expect(container.querySelector("[data-kpi-corner]")).toBeNull();
  });

  it("draws every part of a hero card on the hero's own ground", () => {
    const hero = card("hero");
    expect(part(hero, "label")).toBe(kpiLabel({ tone: "hero" }));
    expect(part(hero, "corner")).toBe(kpiCorner({ tone: "hero" }));
    expect(part(hero, "subtext")).toBe(kpiSubtext({ tone: "hero" }));
    const plain = card("default");
    expect(money(hero)).toContain("text.heroFigure");
    expect(money(plain)).not.toContain("text.heroFigure");
  });
});

describe("KpiCard on the marketing site, which leaves workings out", () => {
  const FLAG = "__FLUMP_OMIT_FIGURE_WORKINGS__";
  afterEach(() => {
    Reflect.deleteProperty(globalThis, FLAG);
    vi.resetModules();
  });

  it("shows the explanation in place of a working", async () => {
    Reflect.set(globalThis, FLAG, true);
    vi.resetModules();
    const { KpiCard: MarketingCard } = await import("./KpiCard");
    render(
      <MarketingCard
        explain="What you own less what you owe."
        label="Net worth"
        value={1200}
        working={{
          kind: "sum",
          figureLabel: "net worth",
          parts: [{ labelKey: "savings", label: "Savings", sign: "+", amount: 1200 }],
          total: 1200,
          resultLabel: "net worth",
        }}
      />,
    );
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "About Net worth",
    ]);
  });
});
