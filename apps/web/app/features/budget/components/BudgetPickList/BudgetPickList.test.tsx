import { BUDGET_PICKS } from "@flump/copy/budget";
import { NO_BUDGET_PICKS } from "@flump/finance-engine/budget";
import type { BudgetPicks } from "@flump/finance-engine/budget";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { BudgetPickList } from "./BudgetPickList";
import type { BudgetPickListProps } from "./BudgetPickList";

const phone = vi.hoisted(() => ({ on: false }));
vi.mock("~/hooks/useIsMobile", () => ({ default: () => phone.on }));

type Over = Partial<BudgetPickListProps>;
const Harness = ({ over, onTicked }: { over: Over; onTicked: (ticked: Array<string>) => void }) => {
  const [picks, setPicks] = useState<BudgetPicks>(NO_BUDGET_PICKS);
  return (
    <BudgetPickList
      disabled={false}
      entries={[]}
      ukRules
      {...over}
      picks={picks}
      onPicksChange={(next) => {
        setPicks(next);
        onTicked([...next.ticked]);
      }}
    />
  );
};
const draw = (over: Over = {}) => {
  let latest: Array<string> = [];
  render(
    <Harness
      over={over}
      onTicked={(ticked) => {
        latest = ticked;
      }}
    />,
  );
  return () => latest;
};
const section = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) });
const isOpen = (name: string) => section(name).getAttribute("aria-expanded");
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const typeOwn = (name: string) => {
  press(BUDGET_PICKS.own);
  fireEvent.change(screen.getByLabelText(BUDGET_PICKS.ownLabel), { target: { value: name } });
  press(BUDGET_PICKS.ownAdd);
};

afterEach(() => {
  phone.on = false;
});

describe("BudgetPickList", () => {
  it("opens every section but Children and Pets on a wide screen", () => {
    draw();
    const open = ["Home", "Bills", "Getting around", "Food and everyday", "Often forgotten"];
    expect(open.map(isOpen)).toEqual(open.map(() => "true"));
    expect(["Children", "Pets"].map(isOpen)).toEqual(["false", "false"]);
  });

  it("opens only the first section on a phone, and a closed one still names its costs", () => {
    phone.on = true;
    draw();
    expect(["Home", "Bills", "Pets"].map(isOpen)).toEqual(["true", "false", "false"]);
    expect(screen.getByText("Pet food, pet insurance, vet bills")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Select all in Bills" })).toBeNull();
  });

  it("Select all ticks one section, then turns into Clear all", () => {
    const ticked = draw();
    press("Select all in Home");
    expect(ticked()).toEqual(["Rent or mortgage", "Home insurance"]);
    expect(screen.getByText("2 ticked")).toBeDefined();
    press("Clear all in Home");
    expect(ticked()).toEqual([]);
  });

  it("a closed section says how many are ticked in it", () => {
    draw();
    fireEvent.click(screen.getByRole("checkbox", { name: "Fuel" }));
    fireEvent.click(section("Getting around"));
    expect(screen.getByText("1 ticked")).toBeDefined();
    expect(screen.getByText(/^Fuel, car insurance/)).toBeDefined();
  });

  it("offers no Select all once the budget has the whole section", () => {
    draw({
      entries: [
        { name: "Rent", category: "housing" },
        { name: "Home insurance", category: "bills" },
      ],
    });
    expect(screen.queryByRole("button", { name: /all in Home$/ })).toBeNull();
    expect(screen.getAllByText(BUDGET_PICKS.inBudget)).toHaveLength(2);
  });

  it("adds a typed cost, already ticked, in a section of its own", () => {
    const ticked = draw();
    typeOwn("  Allotment ");
    expect(ticked()).toEqual(["Allotment"]);
    expect(isOpen("Added by you")).toBe("true");
    expect(screen.getByRole("checkbox", { name: "Allotment" })).toHaveProperty("checked", true);
    expect(screen.getByRole("status").textContent).toBe("Allotment is ticked.");
    // Ready for the next one, and the message goes once it is no longer true.
    const field = screen.getByLabelText(BUDGET_PICKS.ownLabel);
    expect(field).toHaveProperty("value", "");
    expect(document.activeElement).toBe(field);
    fireEvent.click(screen.getByRole("checkbox", { name: "Allotment" }));
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("ticks the listed cost, in its opened section, when the typed one is the same", () => {
    const ticked = draw();
    typeOwn("vet");
    expect(ticked()).toEqual(["Vet bills"]);
    expect(isOpen("Pets")).toBe("true");
  });

  it("says so, and ticks nothing, when the typed cost is already in the budget", () => {
    const ticked = draw({ entries: [{ name: "Allotment", category: "expenses" }] });
    typeOwn("allotment");
    expect(ticked()).toEqual([]);
    expect(screen.getByRole("status").textContent).toBe("allotment is already in your budget.");
  });

  it("changes nothing while the ticked costs are being added", () => {
    draw({ disabled: true });
    for (const box of screen.getAllByRole("checkbox")) {
      expect(box).toHaveProperty("disabled", true);
    }
    expect(screen.getByRole("button", { name: "Select all in Home" })).toHaveProperty(
      "disabled",
      true,
    );
  });
});
