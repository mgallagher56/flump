import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { domAs } from "../../testing";
import { fakeAnimations } from "../../testing/fakeAnimations";
import { DataList } from "./DataList";
import type { DataListItem } from "./DataList";
import { dataListChevron, dataListLabel, dataListRow, dataListValue } from "./DataList.styles";

const labelClass = (row: HTMLElement) => row.firstElementChild?.firstElementChild?.className;
const valueClass = (row: HTMLElement) => row.lastElementChild?.className;

const makeItems = (n: number): Array<DataListItem> =>
  Array.from({ length: n }, (_, i) => ({
    id: `a${i + 1}`,
    label: `Account ${i + 1}`,
    secondary: "Current account",
    value: 1000 * (i + 1),
  }));

describe("DataList", () => {
  it("draws interactive rows with the rounded inset layer, and plain rows without it", () => {
    const { rerender } = render(<DataList interactive items={makeItems(2)} label="Accounts" />);
    for (const row of screen.getAllByRole("listitem")) {
      expect(row.className).toBe(dataListRow({ interactive: true }));
    }
    rerender(<DataList items={makeItems(2)} label="Accounts" />);
    for (const row of screen.getAllByRole("listitem")) {
      expect(row.className).toBe(dataListRow());
    }
    expect(dataListRow({ interactive: true })).not.toBe(dataListRow());
  });

  it("ends each row that opens something in a hidden chevron, and plain rows in none", () => {
    // Hover is the only other cue, and a touch screen never hovers (text-controls audit).
    const { rerender } = render(<DataList interactive items={makeItems(2)} label="Accounts" />);
    for (const row of screen.getAllByRole("listitem")) {
      const last = domAs(row.lastElementChild, HTMLElement);
      expect(last.className).toBe(dataListChevron());
      expect(last.getAttribute("aria-hidden")).toBe("true");
      expect(last.querySelector("svg")).not.toBeNull();
    }
    rerender(<DataList items={makeItems(2)} label="Accounts" />);
    for (const row of screen.getAllByRole("listitem")) {
      expect(row.lastElementChild?.className).toBe(dataListValue());
      expect(row.querySelector("[aria-hidden=true] svg")).toBeNull();
    }
  });

  it("marks only the total row: a stronger top line and a semibold label and figure", () => {
    render(
      <DataList
        items={[
          { id: "tax", label: "Income tax", value: -400 },
          { id: "net", label: "Take-home pay", value: 2600, total: true },
        ]}
        label="What changes"
      />,
    );
    const rows = screen.getAllByRole("listitem");
    const plain = domAs(rows[0], HTMLElement);
    const total = domAs(rows[1], HTMLElement);
    expect(plain.className).toBe(dataListRow());
    expect(total.className).toBe(dataListRow({ total: true }));
    expect(total.className).not.toBe(plain.className);
    expect(labelClass(total)).toBe(dataListLabel({ total: true }));
    expect(labelClass(plain)).toBe(dataListLabel());
    expect(labelClass(total)).not.toBe(labelClass(plain));
    expect(valueClass(total)).toBe(dataListValue({ total: true }));
    expect(valueClass(plain)).toBe(dataListValue());
    expect(valueClass(total)).not.toBe(valueClass(plain));
  });

  it("centres rows only when asked, for rows that end in a button", () => {
    const { rerender } = render(<DataList centred items={makeItems(1)} />);
    expect(screen.getByRole("listitem").className).toContain("ai_center");
    rerender(<DataList items={makeItems(1)} />);
    expect(screen.getByRole("listitem").className).toContain("ai_flex-start");
  });

  it("shows every row without a button when at or under the cap", () => {
    render(<DataList items={makeItems(8)} label="Accounts" />);
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("caps at 8 and offers 'Show all N' with an en-GB formatted count", () => {
    render(<DataList items={makeItems(1234)} label="Accounts" />);
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    expect(screen.getByRole("button", { name: "Show all 1,234 items" })).toBeDefined();
  });

  it("uses a custom noun and limit", () => {
    render(
      <DataList
        items={makeItems(5)}
        label="Accounts"
        limit={3}
        noun={{ one: "account", other: "accounts" }}
      />,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Show all 5 accounts" })).toBeDefined();
  });

  it("expands and moves focus to the first revealed row, then clears its tabindex on blur", () => {
    render(<DataList items={makeItems(12)} label="Accounts" />);
    fireEvent.click(screen.getByRole("button", { name: "Show all 12 items" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(12);
    expect(screen.queryByRole("button")).toBeNull();
    expect(document.activeElement).toBe(screen.getByText("Account 9").closest("li"));
    const row = domAs(screen.getByText("Account 9").closest("li"), HTMLElement);
    expect(row.getAttribute("tabindex")).toBe("-1");
    fireEvent.blur(row);
    expect(row.hasAttribute("tabindex")).toBe(false);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("formats values with Money and shows Not set for null", () => {
    render(
      <DataList
        items={[
          { id: "a", label: "Savings", value: 1234.5, valueProps: { fractionDigits: 2 } },
          { id: "b", label: "Pension", value: null },
          { id: "c", label: "Note" },
        ]}
        label="Accounts"
      />,
    );
    expect(screen.getByText("£1,234.50")).toBeDefined();
    expect(screen.getByText("Not set")).toBeDefined();
  });

  it("renders a custom valueDisplay in place of the figure", () => {
    render(
      <DataList
        items={[{ id: "a", label: "Rent", valueDisplay: <span>Due Friday</span>, value: 5 }]}
        label="Bills"
      />,
    );
    expect(screen.getByText("Due Friday")).toBeDefined();
    expect(screen.queryByText("£5")).toBeNull();
  });
});

describe("DataList focus and values", () => {
  it("does not move focus when it starts expanded", () => {
    render(<DataList defaultExpanded items={makeItems(10)} label="Accounts" />);
    expect(document.activeElement).toBe(document.body);
  });

  it("gives no row a tabindex until rows are revealed", () => {
    render(<DataList items={makeItems(10)} label="Accounts" />);
    const rows = screen.getAllByRole("listitem");
    expect(rows.filter((row) => row.hasAttribute("tabindex"))).toHaveLength(0);
  });

  it("shows a valueDisplay when there is no value", () => {
    const items: Array<DataListItem> = [{ id: "x", label: "Pensions", valueDisplay: "3 accounts" }];
    render(<DataList items={items} label="Accounts" />);
    expect(screen.getByText("3 accounts")).toBeDefined();
  });
});

describe("DataList when its rows change", () => {
  it("opens a space for a new row", () => {
    const animations = fakeAnimations();
    const { rerender } = render(<DataList items={makeItems(2)} label="Accounts" />);
    rerender(<DataList items={makeItems(3)} label="Accounts" />);
    expect(animations.played.map((a) => a.element)).toEqual([screen.getAllByRole("listitem")[2]]);
    animations.restore();
  });
});
