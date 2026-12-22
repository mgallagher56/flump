import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { CollapsibleDrawer, quietOpenLabel } from "./CollapsibleDrawer";

const drawer = (openSignal: number) => (
  <CollapsibleDrawer openSignal={openSignal} title="Category and notes" variant="quiet">
    <p>Inside</p>
  </CollapsibleDrawer>
);

const panel = () => screen.getByText("Body").closest("[data-state]");

describe("CollapsibleDrawer Primitive", () => {
  it("opens each time its signal changes, and can be closed in between", () => {
    const { rerender } = render(drawer(0));
    expect(screen.queryByText("Inside")).toBeNull();
    rerender(drawer(1));
    expect(screen.getByText("Inside")).toBeDefined();
    fireEvent.click(screen.getByRole("button"));
    rerender(drawer(1));
    expect(screen.queryByText("Inside")).toBeNull();
    rerender(drawer(2));
    expect(screen.getByText("Inside")).toBeDefined();
  });

  it("expands and collapses children when trigger button is clicked", () => {
    render(
      <CollapsibleDrawer subtitle="36-month amortisation schedule" title="Repayment Breakdown">
        <div>Schedule row item</div>
      </CollapsibleDrawer>,
    );

    const trigger = screen.getByRole("button", { name: /repayment breakdown/i });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Schedule row item")).toBeNull();

    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Schedule row item")).toBeDefined();
  });

  it("is collapsed by default and controls the body by id", () => {
    render(
      <CollapsibleDrawer title="Schedule">
        <div>Body</div>
      </CollapsibleDrawer>,
    );
    const trigger = screen.getByRole("button");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    // Nothing to point at while collapsed.
    expect(trigger.getAttribute("aria-controls")).toBeNull();
    fireEvent.click(trigger);
    const controls = trigger.getAttribute("aria-controls");
    expect(controls).toBeTruthy();
    expect(document.getElementById(controls ?? "")?.textContent).toBe("Body");
  });

  it("shows an en-GB item count with singular and plural nouns", () => {
    const { rerender } = render(
      <CollapsibleDrawer itemCount={1200} title="Schedule">
        <div>Body</div>
      </CollapsibleDrawer>,
    );
    expect(screen.getByText("1,200 rows")).toBeDefined();
    rerender(
      <CollapsibleDrawer itemCount={1} itemNoun={{ one: "year", other: "years" }} title="Schedule">
        <div>Body</div>
      </CollapsibleDrawer>,
    );
    expect(screen.getByText("1 year")).toBeDefined();
  });

  it("opens still on first paint, and moves only once the reader presses it", () => {
    render(
      <CollapsibleDrawer defaultOpen title="Schedule">
        <div>Body</div>
      </CollapsibleDrawer>,
    );
    expect(panel()?.hasAttribute("data-animate")).toBe(false);
    const trigger = screen.getByRole("button", { name: /Schedule/ });
    fireEvent.click(trigger);
    fireEvent.click(trigger);
    expect(panel()?.hasAttribute("data-animate")).toBe(true);
  });

  it("draws the card trigger as the B14 outline pill with a chevron inside the header", () => {
    render(
      <CollapsibleDrawer closedLabel="Show budget what-ifs" title="Budget what-ifs">
        <div>Body</div>
      </CollapsibleDrawer>,
    );
    const trigger = screen.getByRole("button", { name: "Budget what-ifs" });
    const pill = screen.getByText("Show budget what-ifs");
    expect(trigger.contains(pill)).toBe(true);
    expect(pill.className).toMatch(/bd-c_border\.strong/);
    expect(pill.className).toMatch(/bdr_lg/);
    expect(pill.className).toMatch(/h_control\.sm/);
    expect(pill.querySelector("svg")).not.toBeNull();
    // Same look as the quiet trigger: no teal link text.
    expect(pill.className).toMatch(/c_text\.primary/);
  });

  describe("quiet variant", () => {
    it("keeps the 32px pill but gives coarse pointers a 44px hit area", () => {
      render(
        <CollapsibleDrawer title="Show data" variant="quiet">
          <div>Body</div>
        </CollapsibleDrawer>,
      );
      const trigger = screen.getByRole("button", { name: "Show data" });
      expect(trigger.className).toMatch(/min-h_control\.sm/);
      expect(trigger.className).toMatch(/coarse.*before:h_touch/);
      expect(trigger.className).toMatch(/bd-c_border\.strong/);
    });

    it("wraps a long title inside its container instead of running past it on a phone", () => {
      render(
        <CollapsibleDrawer
          itemCount={3}
          itemNoun={{ one: "record", other: "records" }}
          title="Rental property records for 2026/27"
          variant="quiet"
        >
          <div>Body</div>
        </CollapsibleDrawer>,
      );
      const trigger = screen.getByRole("button", { name: /Rental property records/ });
      expect(trigger.className).toContain("max-w_100%");
      expect(trigger.className).toContain("white-space_normal");
      expect(trigger.className).not.toContain("white-space_nowrap");
      // The count stays whole: "3 records", never "3" and "records" on two lines.
      expect(screen.getByText("3 records").className).toContain("white-space_nowrap");
    });

    it("is a text button named by the title, without the card trailing text", () => {
      render(
        <CollapsibleDrawer
          closedLabel="View full schedule"
          subtitle="Not shown"
          title="Show data"
          variant="quiet"
        >
          <div>Body</div>
        </CollapsibleDrawer>,
      );
      const trigger = screen.getByRole("button", { name: "Show data" });
      expect(trigger.textContent).toBe("Show data");
      expect(screen.queryByText("Not shown")).toBeNull();
      expect(screen.queryByText("View full schedule")).toBeNull();
    });

    it("toggles the body and reads Hide while open", () => {
      render(
        <CollapsibleDrawer title="Show details" variant="quiet">
          <div>Detail row</div>
        </CollapsibleDrawer>,
      );
      const trigger = screen.getByRole("button", { name: "Show details" });
      expect(trigger.getAttribute("aria-expanded")).toBe("false");
      expect(trigger.getAttribute("aria-controls")).toBeNull();
      fireEvent.click(trigger);
      expect(trigger.getAttribute("aria-expanded")).toBe("true");
      const panel = screen.getByText("Detail row").closest("[data-state=open]");
      expect(trigger.getAttribute("aria-controls")).toBe(panel?.id);
      // The visible label (and so the name) switches; aria-expanded still carries the state.
      expect(trigger.textContent).toBe("Hide details");
      expect(screen.getByRole("button", { name: "Hide details" })).toBe(trigger);
      fireEvent.click(trigger);
      expect(screen.queryByText("Detail row")).toBeNull();
      expect(trigger.textContent).toBe("Show details");
      expect(trigger.getAttribute("aria-expanded")).toBe("false");
    });

    it("adds the name context after the visible text, open or closed", () => {
      render(
        <>
          <CollapsibleDrawer nameContext="what you own by month" title="Show data" variant="quiet">
            <div>Own table</div>
          </CollapsibleDrawer>
          <CollapsibleDrawer
            itemCount={3}
            itemNoun={{ one: "month", other: "months" }}
            nameContext="what you owe by month"
            title="Show data"
            variant="quiet"
          >
            <div>Owe table</div>
          </CollapsibleDrawer>
        </>,
      );
      const own = screen.getByRole("button", { name: "Show data: what you own by month" });
      // The visible text stays "Show data"; only the accessible name gains the context.
      expect(own.textContent).toBe("Show data");
      fireEvent.click(own);
      expect(screen.getByRole("button", { name: "Hide data: what you own by month" })).toBe(own);
      expect(
        screen.getByRole("button", { name: "Show data 3 months: what you owe by month" }),
      ).toBeDefined();
    });

    it("uses openLabel while open, and keeps a title that does not start with Show", () => {
      const { unmount } = render(
        <CollapsibleDrawer openLabel="Close the table" title="Show data" variant="quiet">
          <div>Body</div>
        </CollapsibleDrawer>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Show data" }));
      expect(screen.getByRole("button", { name: "Close the table" })).toBeDefined();
      unmount();
      render(
        <CollapsibleDrawer title="How this is worked out" variant="quiet">
          <div>Body</div>
        </CollapsibleDrawer>,
      );
      const trigger = screen.getByRole("button", { name: "How this is worked out" });
      fireEvent.click(trigger);
      expect(trigger.textContent).toBe("How this is worked out");
      expect(trigger.getAttribute("aria-expanded")).toBe("true");
    });

    it("shows the item count on the trigger", () => {
      render(
        <CollapsibleDrawer itemCount={12} title="Show data" variant="quiet">
          <div>Body</div>
        </CollapsibleDrawer>,
      );
      expect(screen.getByText("12 rows")).toBeDefined();
    });
  });

  describe("quietOpenLabel", () => {
    it("swaps a leading Show word for Hide", () => {
      expect(quietOpenLabel("Show data")).toBe("Hide data");
      expect(quietOpenLabel("Show")).toBe("Hide");
      expect(quietOpenLabel("Show: details")).toBe("Hide: details");
    });

    it("leaves titles that do not start with the word Show", () => {
      expect(quietOpenLabel("Showcase")).toBe("Showcase");
      expect(quietOpenLabel("Show_all")).toBe("Show_all");
      expect(quietOpenLabel("Repayments")).toBe("Repayments");
    });

    it("prefers openLabel when given", () => {
      expect(quietOpenLabel("Show data", "Close")).toBe("Close");
    });
  });
});

describe("quietOpenLabel word boundary", () => {
  it.each([
    // A letter, digit or underscore straight after "Show" makes a longer word, kept as it is,
    // matching regex \w. The first and last of each range are checked.
    "Showa",
    "Showz",
    "ShowA",
    "ShowZ",
    "Show0",
    "Show9",
  ])("keeps %j as it is", (title) => {
    expect(quietOpenLabel(title)).toBe(title);
  });

  it.each([
    // "[" sits just after "Z" and "’" well after "z", so neither is a word character.
    ["Show[x]", "Hide[x]"],
    ["Show’s details", "Hide’s details"],
  ])("swaps the Show word in %j", (title, expected) => {
    expect(quietOpenLabel(title)).toBe(expected);
  });
});

describe("CollapsibleDrawer card labels", () => {
  it("names the trigger by the default action text", () => {
    render(
      <CollapsibleDrawer title="Schedule">
        <div>Body</div>
      </CollapsibleDrawer>,
    );
    expect(screen.getByRole("button", { name: /View full schedule/ })).toBeDefined();
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("button", { name: /Hide schedule/ })).toBeDefined();
  });

  it("hides a custom open label from the name, and shows it while open", () => {
    render(
      <CollapsibleDrawer openLabel="Hide details" title="Schedule">
        <div>Body</div>
      </CollapsibleDrawer>,
    );
    const trigger = screen.getByRole("button");
    fireEvent.click(trigger);
    expect(screen.getByText("Hide details").getAttribute("aria-hidden")).toBe("true");
  });

  it("shows a badge and a subtitle", () => {
    render(
      <CollapsibleDrawer badge={<span>Estimate</span>} subtitle="36 months" title="Schedule">
        <div>Body</div>
      </CollapsibleDrawer>,
    );
    expect(screen.getByText("Estimate")).toBeDefined();
    expect(screen.getByText("36 months")).toBeDefined();
  });
});
