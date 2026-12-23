import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { domAs } from "../../testing";
import { Table, TBody, Td, THead, Th, Tr } from "./Table";
import { captionRecipe, sortButton, tableElement, thRecipe } from "./Table.styles";

describe("Table Primitive", () => {
  it("renders financial table with headers and tabular rows", () => {
    render(
      <Table>
        <THead>
          <tr>
            <Th>Account</Th>
            <Th numeric>Balance</Th>
          </tr>
        </THead>
        <TBody>
          <tr>
            <Td>Vanguard LifeStrategy 80%</Td>
            <Td numeric>£34,850</Td>
          </tr>
        </TBody>
      </Table>,
    );

    expect(screen.getByText("Account")).toBeDefined();
    expect(screen.getByText("£34,850")).toBeDefined();
  });

  it("defaults Th scope to col inside THead", () => {
    render(
      <Table>
        <THead>
          <tr>
            <Th>Account</Th>
          </tr>
        </THead>
      </Table>,
    );
    expect(screen.getByRole("columnheader", { name: "Account" }).getAttribute("scope")).toBe("col");
  });

  it("lets row headers pass scope=row explicitly and leaves Th outside THead unscoped", () => {
    render(
      <Table>
        <THead>
          <tr>
            <Th scope="row">Explicit</Th>
          </tr>
        </THead>
        <TBody>
          <tr>
            <Th scope="row">Vanguard</Th>
            <Th>Loose</Th>
          </tr>
        </TBody>
      </Table>,
    );
    expect(screen.getByText("Explicit").getAttribute("scope")).toBe("row");
    expect(screen.getByRole("rowheader", { name: "Vanguard" }).getAttribute("scope")).toBe("row");
    expect(screen.getByText("Loose").hasAttribute("scope")).toBe(false);
  });

  it("renders an optional visually hidden caption as the first child of the table", () => {
    render(
      <Table caption="Debts by APR">
        <THead>
          <tr>
            <Th>Debt</Th>
          </tr>
        </THead>
      </Table>,
    );
    const table = screen.getByRole("table", { name: "Debts by APR" });
    const caption = table.firstElementChild;
    expect(caption?.tagName).toBe("CAPTION");
    expect(caption?.textContent).toBe("Debts by APR");
  });

  it("draws the caption when showCaption is set", () => {
    render(
      <Table caption="Debts by APR" showCaption>
        <TBody />
      </Table>,
    );
    const caption = screen.getByText("Debts by APR");
    expect(caption.tagName).toBe("CAPTION");
    expect(screen.getByRole("table", { name: "Debts by APR" })).toBeDefined();
  });

  it("renders no caption when none is given", () => {
    const { container } = render(
      <Table>
        <TBody />
      </Table>,
    );
    expect(container.querySelector("caption")).toBeNull();
  });

  it("aligns numeric and explicitly aligned cells without inline styles", () => {
    const { container } = render(
      <Table>
        <THead>
          <tr>
            <Th numeric>Balance</Th>
            <Th align="center">Status</Th>
          </tr>
        </THead>
        <TBody>
          <tr>
            <Td numeric>£1</Td>
            <Td align="center">Ok</Td>
            <Td>Left</Td>
          </tr>
        </TBody>
      </Table>,
    );
    expect(container.querySelector("[style]")).toBeNull();
    expect(screen.getByText("Balance").className).toContain("ta_end");
    expect(screen.getByText("Status").className).toContain("ta_center");
    expect(screen.getByText("£1").className).toContain("ta_end");
    expect(screen.getByText("£1").className).toContain("tabular-nums");
    expect(screen.getByText("Left").className).toContain("ta_start");
  });

  it("renders a two-line cell with a muted secondary line", () => {
    render(
      <Table>
        <TBody>
          <tr>
            <Td secondary="Current account">Monzo Joint</Td>
          </tr>
        </TBody>
      </Table>,
    );
    expect(screen.getByText("Monzo Joint")).toBeDefined();
    expect(screen.getByText("Current account")).toBeDefined();
  });

  it("exposes the stacked label on cells as data-label", () => {
    render(
      <Table>
        <TBody>
          <tr>
            <Td label="Balance" numeric>
              £1
            </Td>
            <Td>No label</Td>
          </tr>
        </TBody>
      </Table>,
    );
    expect(screen.getByText("£1").getAttribute("data-label")).toBe("Balance");
    expect(screen.getByText("No label").hasAttribute("data-label")).toBe(false);
  });

  it("adds no ARIA roles when not stacked, and Tr renders a plain row", () => {
    render(
      <Table caption="Plain">
        <THead>
          <Tr>
            <Th>A</Th>
          </Tr>
        </THead>
        <TBody>
          <Tr>
            <Td>1</Td>
          </Tr>
        </TBody>
      </Table>,
    );
    const table = screen.getByRole("table", { name: "Plain" });
    expect(table.hasAttribute("role")).toBe(false);
    expect(table.querySelector("[role]")).toBeNull();
  });

  it("adds explicit table, rowgroup, row, columnheader, rowheader and cell roles when stacked", () => {
    const { container } = render(
      <Table caption="Stacked" stacked>
        <THead>
          <Tr>
            <Th>Account</Th>
            <Th numeric>Balance</Th>
          </Tr>
        </THead>
        <TBody>
          <Tr>
            <Th scope="row">Monzo</Th>
            <Td label="Balance" numeric>
              £1
            </Td>
          </Tr>
        </TBody>
      </Table>,
    );
    expect(container.querySelector("table")?.getAttribute("role")).toBe("table");
    expect(container.querySelector("thead")?.getAttribute("role")).toBe("rowgroup");
    expect(container.querySelector("tbody")?.getAttribute("role")).toBe("rowgroup");
    expect(container.querySelectorAll("tr[role=row]")).toHaveLength(2);
    expect(screen.getAllByRole("columnheader")).toHaveLength(2);
    expect(screen.getByRole("rowheader", { name: "Monzo" })).toBeDefined();
    expect(screen.getByRole("cell", { name: "£1" })).toBeDefined();
  });

  it("warns in dev when a stacked body Td after the first has no label", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <Table stacked>
        <TBody>
          <Tr>
            <Td>Title, no label needed</Td>
            <Td numeric>£1</Td>
          </Tr>
        </TBody>
      </Table>,
    );
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("does not warn when every later Td is labelled, or when not stacked", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <Table stacked>
        <TBody>
          <Tr>
            <Td>Title</Td>
            <Td label="Balance">£1</Td>
          </Tr>
        </TBody>
      </Table>,
    );
    render(
      <Table>
        <TBody>
          <Tr>
            <Td>Title</Td>
            <Td>£1</Td>
          </Tr>
        </TBody>
      </Table>,
    );
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("keeps the original bordered card by default and drops it for the soft appearance", () => {
    const { container, rerender } = render(
      <Table>
        <TBody />
      </Table>,
    );
    expect(domAs(container.firstElementChild, HTMLElement).className).toContain("bd-w_1px");
    rerender(
      <Table appearance="soft">
        <TBody />
      </Table>,
    );
    expect(domAs(container.firstElementChild, HTMLElement).className).not.toContain("bd-w_1px");
  });

  it("makes the wrapper a focusable, labelled region only when the table overflows sideways", () => {
    const widths = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(800);
    const client = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    const { container, unmount } = render(
      <Table caption="Estimated figures">
        <TBody>
          <Tr>
            <Td>£1</Td>
          </Tr>
        </TBody>
      </Table>,
    );
    const wrapper = domAs(container.firstElementChild, HTMLElement);
    expect(wrapper.getAttribute("tabindex")).toBe("0");
    expect(wrapper.getAttribute("role")).toBe("region");
    expect(wrapper.getAttribute("aria-label")).toBe("Estimated figures");
    unmount();
    widths.mockReturnValue(300);
    const { container: fits } = render(
      <Table caption="Estimated figures">
        <TBody>
          <Tr>
            <Td>£1</Td>
          </Tr>
        </TBody>
      </Table>,
    );
    expect(domAs(fits.firstElementChild, HTMLElement).hasAttribute("tabindex")).toBe(false);
    widths.mockRestore();
    client.mockRestore();
  });

  it("keeps tabular figures by default and lets a `text` cell opt out for its hyphen (R2-8)", () => {
    // Inter's tnum widens "-" (7.4px to 10.4px at 16px), so "Self-employed" read "Self - employed".
    const { container } = render(
      <Table>
        <THead>
          <tr>
            <Th text>Employment</Th>
            <Th>Year</Th>
            <Th numeric>Income</Th>
          </tr>
        </THead>
        <TBody>
          <tr>
            <Td text>Self-employed</Td>
            <Td>2026/27</Td>
            <Td numeric>£1,234</Td>
          </tr>
        </TBody>
      </Table>,
    );
    expect(container.querySelector("table")?.className).toContain("tabular-nums");
    // A default cell inherits the table's tabular figures and does not reset them.
    expect(screen.getByText("2026/27").className).not.toContain("fv-num_normal");
    expect(screen.getByText("Year").className).not.toContain("fv-num_normal");
    expect(screen.getByText("Self-employed").className).toContain("fv-num_normal");
    expect(screen.getByText("Employment").className).toContain("fv-num_normal");
    expect(screen.getByText("£1,234").className).toContain("tabular-nums");
  });

  it("keeps classic cells on one line but lets a word cell wrap, so a long name fits a phone", () => {
    render(
      <Table>
        <TBody>
          <tr>
            <Td text>Mortgage interest on the flat</Td>
            <Td>6 Apr 2026</Td>
            <Td numeric>£400</Td>
          </tr>
        </TBody>
      </Table>,
    );
    expect(screen.getByText("Mortgage interest on the flat").className).not.toContain(
      "white-space_nowrap",
    );
    expect(screen.getByText("6 Apr 2026").className).toContain("white-space_nowrap");
    expect(screen.getByText("£400").className).toContain("white-space_nowrap");
  });

  it("makes the scroll wrapper the containing block, so a hidden label cannot widen the page", () => {
    const { container } = render(
      <Table caption="Records">
        <TBody />
      </Table>,
    );
    expect(domAs(container.firstElementChild, HTMLElement).className).toContain("pos_relative");
  });

  it("leaves aria-sort off headers that cannot sort", () => {
    render(
      <Table>
        <THead>
          <tr>
            <Th sortDirection="asc">Record</Th>
          </tr>
        </THead>
      </Table>,
    );
    expect(screen.getByRole("columnheader", { name: "Record" }).hasAttribute("aria-sort")).toBe(
      false,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("supports sortable column headers with aria-sort and click handler", () => {
    const onSort = vi.fn();
    render(
      <Table>
        <THead>
          <tr>
            <Th sortDirection="asc" onSort={onSort}>
              Record
            </Th>
            <Th numeric sortDirection="none" onSort={vi.fn()}>
              Amount
            </Th>
          </tr>
        </THead>
      </Table>,
    );
    const recordHeader = screen.getByRole("columnheader", { name: /Record/ });
    expect(recordHeader.getAttribute("aria-sort")).toBe("ascending");
    fireEvent.click(screen.getByRole("button", { name: "Record" }));
    expect(onSort).toHaveBeenCalledTimes(1);

    // An unsorted sortable column says "none"; the sort control is a native button, so Enter and
    // Space work from the keyboard.
    const amountHeader = screen.getByRole("columnheader", { name: /Amount/ });
    expect(amountHeader.getAttribute("aria-sort")).toBeNull();
    const amountButton = screen.getByRole("button", { name: "Amount" });
    expect(amountButton.tagName).toBe("BUTTON");
    expect(amountButton.getAttribute("type")).toBe("button");
  });

  it("keeps only the caller's class on a bare header, with the sort button and aria-sort", () => {
    render(
      <table>
        <thead>
          <tr>
            <Th bare className="feature-header" sortDirection="desc" onSort={vi.fn()}>
              Age
            </Th>
          </tr>
        </thead>
      </table>,
    );
    const header = screen.getByRole("columnheader", { name: /Age/ });
    expect(header.className).toBe("feature-header");
    expect(header.getAttribute("aria-sort")).toBe("descending");
    expect(screen.getByRole("button", { name: "Age" })).toBeDefined();
  });
});

const renderTable = () =>
  render(
    <Table caption="Estimated figures">
      <TBody>
        <Tr>
          <Td>£1</Td>
        </Tr>
      </TBody>
    </Table>,
  );

describe("Table sideways overflow", () => {
  it("treats one pixel of rounding as fitting and two as overflowing", () => {
    const client = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    const widths = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(301);
    try {
      const fits = renderTable();
      expect(domAs(fits.container.firstElementChild, HTMLElement).hasAttribute("role")).toBe(false);
      fits.unmount();
      widths.mockReturnValue(302);
      const { container } = renderTable();
      expect(domAs(container.firstElementChild, HTMLElement).getAttribute("role")).toBe("region");
    } finally {
      widths.mockRestore();
      client.mockRestore();
    }
  });

  it("measures again when the wrapper or the table resizes, and stops when unmounted", () => {
    const observers: Array<{
      callback: () => void;
      observed: Array<Element>;
      disconnect: () => void;
    }> = [];
    class StubResizeObserver {
      observed: Array<Element> = [];
      disconnect = vi.fn();
      constructor(public callback: () => void) {
        observers.push(this);
      }
      observe(el: Element) {
        this.observed.push(el);
      }
      unobserve() {}
    }
    vi.stubGlobal("ResizeObserver", StubResizeObserver);
    const client = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    const widths = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(300);
    try {
      const { container, unmount } = renderTable();
      const wrapper = domAs(container.firstElementChild, HTMLElement);
      expect(wrapper.hasAttribute("role")).toBe(false);
      const observer = observers[0];
      expect(observer?.observed).toEqual([wrapper, wrapper.firstElementChild]);
      widths.mockReturnValue(800);
      act(() => observer?.callback());
      expect(wrapper.getAttribute("role")).toBe("region");
      unmount();
      expect(observer?.disconnect).toHaveBeenCalled();
    } finally {
      widths.mockRestore();
      client.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});

const header = (th: ReactNode) => (
  <table>
    <thead>
      <tr>{th}</tr>
    </thead>
  </table>
);

const unlabelled = (stacked: boolean) => (
  <Table stacked={stacked}>
    <TBody>
      <Tr>
        <Td>Title</Td>
        <Td>£1</Td>
      </Tr>
    </TBody>
  </Table>
);

describe("Table looks, sort icons and the missing label warning", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("draws a header in a plain table as a classic one, with no stacked role", () => {
    render(header(<Th scope="col">Lender</Th>));
    const th = screen.getByText("Lender");
    expect(th.hasAttribute("role")).toBe(false);
    expect(th.className).toBe(thRecipe({ align: "start", appearance: "classic", text: false }));
  });

  it.each([
    ["asc", "lucide-arrow-up"],
    ["desc", "lucide-arrow-down"],
    ["none", "lucide-arrow-up-down"],
    [undefined, "lucide-arrow-up-down"],
  ] as const)("shows the way a column is sorted: %s", (sortDirection, icon) => {
    render(
      header(
        <Th sortDirection={sortDirection} onSort={() => {}}>
          Lender
        </Th>,
      ),
    );
    const svg = screen.getByRole("button", { name: "Lender" }).querySelector("svg");
    expect(svg?.classList.contains(icon)).toBe(true);
  });

  it("puts a figure column's sort button at the end, over its figures", () => {
    render(
      header(
        <Th numeric onSort={() => {}}>
          Balance
        </Th>,
      ),
    );
    expect(screen.getByRole("button").className).toBe(sortButton({ align: "end" }));
    expect(sortButton({ align: "end" })).not.toBe(sortButton({ align: "start" }));
  });

  it("takes its look from its props", () => {
    render(
      <Table appearance="soft" caption="Lenders" stacked>
        <TBody />
      </Table>,
    );
    const table = screen.getByRole("table", { name: "Lenders" });
    expect(table.className).toBe(
      tableElement({ appearance: "soft", stacked: true, sticky: false }),
    );
    expect(table.className).not.toBe(tableElement());
    // Read out, not drawn, unless the page asks for it.
    expect(screen.getByText("Lenders").className).not.toBe(captionRecipe());
  });

  it("is an ordinary box in the first HTML, before anything is measured", () => {
    const html = renderToString(
      <Table caption="Lenders">
        <TBody />
      </Table>,
    );
    expect(html).not.toContain('role="region"');
  });

  it("measures once where the browser cannot watch for resizes", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(800);
    render(
      <Table caption="Lenders">
        <TBody />
      </Table>,
    );
    expect(screen.getByRole("region", { name: "Lenders" })).toBeDefined();
  });

  it("warns when a table starts to stack later, and never in a production build", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { rerender, unmount } = render(unlabelled(false));
    expect(warn).not.toHaveBeenCalled();
    rerender(unlabelled(true));
    expect(warn).toHaveBeenCalledTimes(1);
    unmount();
    vi.stubEnv("NODE_ENV", "production");
    render(unlabelled(true));
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("asks for no label outside the table's body", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <Table stacked>
        <THead>
          <Tr>
            <Td>Title</Td>
            <Td>£1</Td>
          </Tr>
        </THead>
      </Table>,
    );
    expect(warn).not.toHaveBeenCalled();
  });
});
