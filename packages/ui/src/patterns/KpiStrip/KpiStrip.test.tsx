import { render, screen } from "@testing-library/react";
import { Fragment } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { KpiCard } from "../../primitives/KpiCard/KpiCard";
import { countUnsetKpis, KpiStrip } from "./KpiStrip";

/**
 * Two equal halves at default text; one column when a half would be under 7rem (a phone at 200%
 * text), never more than two (phone sweep 4).
 */
const TWO_UP_CLASS =
  "grid-tc_repeat(auto-fit,_minmax(max(7rem,_calc(50%_-_token(spacing.2.5))),_1fr))";

const strip = (id?: string) => (
  <KpiStrip emptyPrompt={{ title: `Add details ${id ?? "x"}`, id }}>
    <KpiCard label="Rate" value={null} />
  </KpiStrip>
);

describe("KpiStrip Pattern", () => {
  it("renders children in horizontal grid", () => {
    render(
      <KpiStrip columns={4}>
        <div>Metric A</div>
        <div>Metric B</div>
      </KpiStrip>,
    );
    expect(screen.getByText("Metric A")).toBeDefined();
    expect(screen.getByText("Metric B")).toBeDefined();
  });

  it("leaves the cards at the page's density, so their corners match every other card", () => {
    const { container } = render(
      <KpiStrip>
        <div>Metric A</div>
      </KpiStrip>,
    );
    expect(container.firstElementChild?.getAttribute("data-kpi-strip")).toBe("cards");
    expect(container.querySelector("[data-density]")).toBeNull();
  });

  it.each([1, 2, 3, 4] as const)("supports %i columns", (columns) => {
    const { container } = render(
      <KpiStrip columns={columns}>
        <div>Metric</div>
      </KpiStrip>,
    );
    expect(container.firstElementChild?.className).toContain("grid-tc_");
  });

  it("marks its row, which the page's background bubbles rest behind", () => {
    const { container } = render(
      <KpiStrip>
        <KpiCard label="Saved" value={1} />
      </KpiStrip>,
    );
    expect(container.querySelector("[data-card-row]")).not.toBeNull();
  });

  it("renders every child even when there are more than four", () => {
    render(
      <KpiStrip columns={4}>
        {["A", "B", "C", "D", "E"].map((n) => (
          <div key={n}>Metric {n}</div>
        ))}
      </KpiStrip>,
    );
    expect(screen.getAllByText(/Metric [A-E]/)).toHaveLength(5);
  });

  it("renders an items tuple and sizes columns from its length", () => {
    const { container } = render(
      <KpiStrip items={[<div key="a">One</div>, <div key="b">Two</div>]} />,
    );
    expect(screen.getByText("One")).toBeDefined();
    expect(screen.getByText("Two")).toBeDefined();
    const twoCol = container.firstElementChild?.className;
    const { container: four } = render(
      <KpiStrip items={[<i key="1">1</i>, <i key="2">2</i>, <i key="3">3</i>, <i key="4">4</i>]} />,
    );
    expect(four.firstElementChild?.className).not.toBe(twoCol);
  });

  it("defaults to three columns", () => {
    const { container } = render(
      <KpiStrip>
        <div>A</div>
      </KpiStrip>,
    );
    const { container: three } = render(
      <KpiStrip columns={3}>
        <div>A</div>
      </KpiStrip>,
    );
    expect(container.firstElementChild?.className).toBe(three.firstElementChild?.className);
  });

  const prompt = {
    title: "Add your interest rate and term to see your payment breakdown",
    action: <a href="/edit">Update your details</a>,
  };

  it("replaces the strip with one prompt when half or more cards are unset", () => {
    render(
      <KpiStrip emptyPrompt={prompt}>
        <KpiCard label="Balance" value={182_000} />
        <KpiCard label="Rate" value={null} />
      </KpiStrip>,
    );
    expect(screen.getByRole("heading", { name: prompt.title })).toBeDefined();
    expect(screen.getByRole("link", { name: "Update your details" })).toBeDefined();
    expect(screen.queryByText("Balance")).toBeNull();
    expect(screen.queryByText("Not set")).toBeNull();
  });

  it("keeps the cards when fewer than half are unset", () => {
    render(
      <KpiStrip emptyPrompt={prompt}>
        <KpiCard label="Balance" value={182_000} />
        <KpiCard label="Payment" value={940} />
        <KpiCard label="Rate" value={null} />
      </KpiStrip>,
    );
    expect(screen.getByText("Balance")).toBeDefined();
    expect(screen.getByText("Not set")).toBeDefined();
    expect(screen.queryByRole("heading", { name: prompt.title })).toBeNull();
  });

  it("does not count loading cards as unset, and reads an explicit unset prop", () => {
    const { rerender } = render(
      <KpiStrip emptyPrompt={prompt}>
        <KpiCard label="Balance" loading />
        <KpiCard label="Rate" value={4.5} />
      </KpiStrip>,
    );
    expect(screen.queryByRole("heading", { name: prompt.title })).toBeNull();
    rerender(
      <KpiStrip
        emptyPrompt={prompt}
        items={[<KpiCard key="a" label="Rate" unset value="Unknown" />, <div key="b">Other</div>]}
      />,
    );
    expect(screen.getByRole("heading", { name: prompt.title })).toBeDefined();
  });

  it("warns in development and keeps the cards when no prompt is given", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render(
      <KpiStrip>
        <KpiCard label="Rate" value={null} />
        <KpiCard label="Term" value={null} />
      </KpiStrip>,
    );
    expect(screen.getAllByText("Not set")).toHaveLength(2);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("emptyPrompt"));
    warn.mockRestore();
  });

  it("counts unset cards", () => {
    expect(
      countUnsetKpis([
        <KpiCard key="a" label="A" value={null} />,
        <KpiCard key="b" label="B" value={1} />,
        <div key="c">C</div>,
      ]),
    ).toEqual({ total: 3, unset: 1 });
  });

  it("looks through Fragments when counting unset cards", () => {
    expect(
      countUnsetKpis(
        <>
          <KpiCard label="A" value={null} />
          <Fragment key="nested">
            <KpiCard label="B" value={null} />
            <KpiCard label="C" value={1} />
          </Fragment>
        </>,
      ),
    ).toEqual({ total: 3, unset: 2 });
  });

  it("gives each empty prompt a unique id by default, and keeps a given one", () => {
    const { container } = render(
      <>
        {strip()}
        {strip()}
        {strip("mine")}
      </>,
    );
    const ids = Array.from(container.querySelectorAll("[data-kpi-strip='empty'] > [id]")).map(
      (el) => el.id,
    );
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    expect(ids).not.toContain("kpi-strip-empty");
    expect(ids[2]).toBe("mine");
  });

  it("sets 3 cards as two columns with the third full width at phone width (P20)", () => {
    const { container } = render(
      <KpiStrip columns={3}>
        <div>A</div>
        <div>B</div>
        <div>C</div>
      </KpiStrip>,
    );
    const cls = container.firstElementChild?.className ?? "";
    expect(cls).toContain(TWO_UP_CLASS);
    expect(cls).toContain("sm:grid-tc_repeat(3,_minmax(0,_1fr))");
    // The third card spans both columns below sm, and takes its own column from sm.
    expect(cls).toContain("[&_>_:nth-child(3):last-child]:grid-c_1_/_-1");
    expect(cls).toContain("[&_>_:nth-child(3):last-child]:sm:grid-c_auto");
  });

  it("gives each card three shared rows, so values line up when a label wraps (P21)", () => {
    const { container } = render(
      <KpiStrip columns={2}>
        <KpiCard label="Total you owe across every debt" value={12_000} />
        <KpiCard label="Rate" value="19.9%" />
      </KpiStrip>,
    );
    const cls = container.firstElementChild?.className ?? "";
    expect(cls).toContain("[&_>_[data-kpi-card]]:grid-tr_subgrid");
    expect(cls).toContain("[&_>_[data-kpi-card]]:grid-r_span_3");
    // Each card is one full-width column, so the value box (a size container) is as wide as it.
    expect(cls).toContain("[&_>_[data-kpi-card]]:grid-tc_minmax(0,_1fr)");
    // Each card has exactly three row items for the subgrid: label, value and (here, none) foot.
    for (const card of container.querySelectorAll("[data-kpi-card]")) {
      expect(card.children.length).toBeLessThanOrEqual(3);
    }
  });

  it("splits two cards into equal halves of the full width, so the strip lines up with the hero", () => {
    const { container } = render(
      <KpiStrip columns={2}>
        <div>A</div>
        <div>B</div>
      </KpiStrip>,
    );
    const cls = container.firstElementChild?.className ?? "";
    expect(cls).toContain(TWO_UP_CLASS);
    // Never capped to a narrower grid at any width.
    expect(cls).not.toContain("lg:grid-tc");
    expect(cls).not.toContain("sm:grid-tc");
  });

  it("stacks the cards at large text instead of squeezing two figures into a phone row", () => {
    const { container } = render(
      <KpiStrip columns={4}>
        <div>A</div>
        <div>B</div>
        <div>C</div>
        <div>D</div>
      </KpiStrip>,
    );
    const cls = container.firstElementChild?.className ?? "";
    // Below sm: at most two columns, each at least 7rem (rem follows the text size).
    expect(cls).toContain(TWO_UP_CLASS);
    expect(cls).toContain("sm:grid-tc_repeat(4,_minmax(0,_1fr))");
    // Four across a tablet keep the phone's 14px padding until there is room for the full 20px.
    expect(cls).toContain("[&_>_[data-kpi-card]]:sm:p_3.5");
    expect(cls).toContain("[&_>_[data-kpi-card]]:lg:p_density.cardPad");
  });

  it("rejects a fifth item at compile time", () => {
    render(
      <KpiStrip
        items={[
          <i key="1">1</i>,
          <i key="2">2</i>,
          <i key="3">3</i>,
          <i key="4">4</i>,
          // @ts-expect-error a strip holds at most four items
          <i key="5">5</i>,
        ]}
      />,
    );
    expect(screen.getByText("5")).toBeDefined();
  });
});

const MixedStrip = () => (
  <KpiStrip columns={4}>
    <KpiCard label="Monthly payment" value={305} valueFormat={{ fractionDigits: 0 }} />
    <KpiCard label="Debt-free date" value="December 2029" />
    <KpiCard label="Debts" value={<span>3</span>} />
    <KpiCard label="Interest rate" subtext="Average across your debts" value="19.9%" />
  </KpiStrip>
);

describe("KpiStrip one value size (R2-2)", () => {
  it("gives every value the same numeric.kpi text style, whatever its content", () => {
    const { container } = render(<MixedStrip />);
    const values = [...container.querySelectorAll("[data-kpi-value]")];
    expect(values).toHaveLength(4);
    const classes = new Set(values.map((v) => v.className));
    expect(classes.size).toBe(1);
    expect(values[0]?.className).toContain("textStyle_numeric.kpi");
    // The money value carries no size of its own that could outgrow the date beside it.
    const money = screen.getByText("£305");
    expect(money.className).not.toMatch(/fs_|fontSize|clamp/);
  });

  it("stretches cards to the row height and pins the caption to the bottom", () => {
    const { container } = render(<MixedStrip />);
    expect(container.firstElementChild?.className).toContain("ai_stretch");
    const caption = screen.getByText("Average across your debts");
    expect(caption.className).toContain("mt_auto");
  });
});

describe("KpiStrip unset counting edges", () => {
  const prompt = { title: "Add your details to see these figures" };

  it("counts any element given unset, not only a KpiCard", () => {
    expect(
      countUnsetKpis([
        <div key="a" {...({ unset: true } as object)}>
          A
        </div>,
        <KpiCard key="b" label="B" value={1} />,
      ]),
    ).toEqual({ total: 2, unset: 1 });
  });

  it("does not count plain text between the cards as a card", () => {
    expect(countUnsetKpis(["Note", <KpiCard key="a" label="A" value={null} />])).toEqual({
      total: 1,
      unset: 1,
    });
  });

  it("shows no prompt for a strip with no cards", () => {
    render(<KpiStrip emptyPrompt={prompt}>{[]}</KpiStrip>);
    expect(screen.queryByRole("heading", { name: prompt.title })).toBeNull();
  });

  it("gives the prompt a level 2 heading unless told otherwise", () => {
    render(
      <KpiStrip emptyPrompt={prompt}>
        <KpiCard label="Rate" value={null} />
      </KpiStrip>,
    );
    expect(screen.getByRole("heading", { level: 2, name: prompt.title })).toBeDefined();
  });

  it("uses the heading level the prompt asks for", () => {
    render(
      <KpiStrip emptyPrompt={{ ...prompt, headingLevel: "h3" }}>
        <KpiCard label="Rate" value={null} />
      </KpiStrip>,
    );
    expect(screen.getByRole("heading", { level: 3, name: prompt.title })).toBeDefined();
  });

  it("does not warn when a prompt is given or when most cards are set", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render(
      <>
        <KpiStrip emptyPrompt={prompt}>
          <KpiCard label="Rate" value={null} />
        </KpiStrip>
        <KpiStrip>
          <KpiCard label="Balance" value={182_000} />
          <KpiCard label="Payment" value={940} />
          <KpiCard label="Rate" value={null} />
        </KpiStrip>
      </>,
    );
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
