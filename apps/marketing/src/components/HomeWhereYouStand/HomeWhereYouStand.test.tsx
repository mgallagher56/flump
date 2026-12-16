import { expectPageRules } from "@repo/ui/testing";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { HomeWhereYouStand } from "./HomeWhereYouStand";

/** Both parts, in the order "Start in minutes" places them: the fields, then the figures. */
const demo = (
  <MemoryRouter>
    <HomeWhereYouStand>
      {({ fields, figures }) => (
        <>
          <div data-testid="part-fields">{fields}</div>
          <div data-testid="part-figures">{figures}</div>
        </>
      )}
    </HomeWhereYouStand>
  </MemoryRouter>
);

/** What a screen reader hears for a result (the moving digits are hidden from it). */
const heard = (id: string) => screen.getByTestId(id).querySelector("span > span")?.textContent;
const drawn = (id: string) =>
  screen.getByTestId(id).querySelector('[aria-hidden="true"]')?.textContent ??
  screen.getByTestId(id).textContent;

const type = (label: string, value: string) => {
  const input = screen.getByLabelText(label, { exact: false, selector: "input" });
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};

function playFor(ms: number) {
  for (let t = 0; t < ms; t += 16) {
    act(() => {
      vi.advanceTimersByTime(16);
    });
  }
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("HomeWhereYouStand", () => {
  it("starts from the example figures with the three results in the server HTML", () => {
    const html = renderToString(demo);
    expect(html).toContain("£14,000");
    expect(html).toContain("£500");
    expect(html).toContain("About 3 months");
    expect(html).not.toContain("data-moving");
  });

  it("names the five fields in two groups, and the three figures as the app's Home page does", () => {
    render(demo);
    // Two parts for the steps to place: every field in the first, every figure in the second.
    expect(screen.getByTestId("part-fields").querySelectorAll("input")).toHaveLength(5);
    expect(screen.getByTestId("part-fields").querySelector("dl")).toBeNull();
    expect(screen.getByTestId("part-figures").querySelectorAll("input")).toHaveLength(0);
    expect(screen.getByTestId("part-figures").querySelectorAll("dt")).toHaveLength(3);
    expect(screen.getByRole("group", { name: "What you have" })).toBeDefined();
    expect(screen.getByRole("group", { name: "Each month" })).toBeDefined();
    for (const label of [
      "Savings and investments",
      "Everything else you own",
      "What you owe",
      "Comes in each month",
      "Goes out each month",
    ]) {
      expect(screen.getByLabelText(label, { exact: false, selector: "input" })).toBeDefined();
    }
    const terms = screen.getAllByRole("term").map((t) => t.textContent);
    expect(terms).toEqual(["Net worth", "Left over each month", "Breathing room"]);
  });

  it("updates as the visitor types, the money gliding to its new value", () => {
    render(demo);
    type("Savings and investments", "9500");
    // 9,500 + 20,000 - 12,000 = 17,500, heard at once; 9,500 / 1,900 = 5 months.
    expect(heard("where-net-worth")).toBe("£17,500");
    expect(screen.getByTestId("where-breathing-room").textContent).toBe("About 5 months");
    playFor(700);
    expect(drawn("where-net-worth")).toBe("£17,500");
  });

  it("says Short each month for a short month, in the same neutral figure", () => {
    render(demo);
    type("Goes out each month", "2600");
    playFor(700);
    expect(screen.getAllByRole("term").map((t) => t.textContent)).toContain("Short each month");
    expect(heard("where-left-over")).toMatch(/^[-−]£200$/);
  });

  it("shows Not set for a figure whose field is emptied", () => {
    render(demo);
    type("Comes in each month", "");
    expect(screen.getByTestId("where-left-over").textContent).toBe("Not set");
    type("Comes in each month", "2400");
    type("Goes out each month", "");
    expect(screen.getByTestId("where-breathing-room").textContent).toBe("Not set");
    // Income and nothing going out: the income alone, as the app's Home strip shows it.
    expect(screen.getAllByRole("term").map((t) => t.textContent)).toContain("Comes in each month");
    expect(heard("where-left-over")).toBe("£2,400");
  });

  it("carries no tax figure, so no estimate notice", () => {
    const { container } = render(demo);
    expect(container.textContent).not.toMatch(/Income Tax|National Insurance|Unverified/);
    expectPageRules(container, { projectionNotices: 0 });
  });
});
