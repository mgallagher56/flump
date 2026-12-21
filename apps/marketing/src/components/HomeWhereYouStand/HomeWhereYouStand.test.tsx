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
    toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"],
  });
  // Take-home pay is for the tax year by the clock: pin it inside 2026/27.
  vi.setSystemTime(new Date("2026-11-15T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("HomeWhereYouStand", () => {
  it("starts from the example figures with the three results in the server HTML", () => {
    const html = renderToString(demo);
    // 6,000 + 20,000 - 4,000 = £22,000; take-home 2,393 - 1,900 = £493; 6,000 / 1,900, about 3.
    expect(html).toContain("£22,000");
    expect(html).toContain("£493");
    expect(html).toContain("About 3 months");
    expect(html).not.toContain("data-moving");
  });

  it("asks what comes in and goes out first, then what you own and owe (owner, 20 Dec 2026)", () => {
    render(demo);
    // Two parts for the steps to place: every field in the first, every figure in the second.
    const inputs = Array.from(screen.getByTestId("part-fields").querySelectorAll("input"));
    expect(inputs.map((input) => input.dataset.testid)).toEqual([
      "where-input-salary",
      "where-input-goesOut",
      "where-input-cash",
      "where-input-home",
      "where-input-owed",
    ]);
    expect(screen.getByTestId("part-fields").querySelector("dl")).toBeNull();
    expect(screen.getByTestId("part-figures").querySelectorAll("input")).toHaveLength(0);
    expect(screen.getByRole("group", { name: "Comes in and goes out" })).toBeDefined();
    expect(screen.getByRole("group", { name: "What you own and owe" })).toBeDefined();
    // A yearly salary, not monthly take-home; no pension; the home's equity; loans and cards.
    expect(screen.getByText("What it is worth less the mortgage, if you own one")).toBeDefined();
    expect(screen.getByText("Loans and credit cards")).toBeDefined();
    expect(screen.getByTestId("part-fields").textContent).not.toMatch(/[Pp]ension|After tax/);
    const terms = screen.getAllByRole("term").map((t) => t.textContent);
    expect(terms).toEqual(["Net worth", "Left over each month", "Breathing room"]);
    expect(screen.getByText("Estimated take-home pay of £2,393 less what goes out.")).toBeDefined();
  });

  it("updates as the visitor types, the money gliding to its new value", () => {
    render(demo);
    type("Savings and investments", "9500");
    // 9,500 + 20,000 - 4,000 = 25,500, heard at once; 9,500 / 1,900 = 5 months.
    expect(heard("where-net-worth")).toBe("£25,500");
    expect(screen.getByTestId("where-breathing-room").textContent).toBe("About 5 months");
    playFor(700);
    expect(drawn("where-net-worth")).toBe("£25,500");
  });

  it("says Short each month for a short month, in the same neutral figure", () => {
    render(demo);
    type("Goes out each month", "2593");
    playFor(700);
    expect(screen.getAllByRole("term").map((t) => t.textContent)).toContain("Short each month");
    // 2,393 - 2,593 = -200.
    expect(heard("where-left-over")).toMatch(/^[-−]£200$/);
  });

  it("shows Not set for a figure whose field is emptied", () => {
    render(demo);
    type("Yearly salary", "");
    expect(screen.getByTestId("where-left-over").textContent).toBe("Not set");
    type("Yearly salary", "35000");
    type("Goes out each month", "");
    expect(screen.getByTestId("where-breathing-room").textContent).toBe("Not set");
    // Income and nothing going out: the take-home alone, as the app's Home strip shows it.
    expect(screen.getAllByRole("term").map((t) => t.textContent)).toContain("Comes in each month");
    expect(heard("where-left-over")).toBe("£2,393");
  });

  it("carries one estimate notice, short, with the take-home assumptions beside it (R6)", () => {
    const { container } = render(demo);
    expectPageRules(container, { projectionNotices: 1 });
    expect(screen.getByRole("button", { name: "About Unverified estimate" })).toBeDefined();
    expect(screen.getByTestId("where-assumptions").textContent).toBe(
      "Take-home pay uses 2026 to 2027 rates outside Scotland, with no pension or student loan.",
    );
    // No salary, no tax worked out: no notice.
    type("Yearly salary", "");
    expect(container.querySelectorAll('[data-notice="projection"]')).toHaveLength(0);
  });
});
