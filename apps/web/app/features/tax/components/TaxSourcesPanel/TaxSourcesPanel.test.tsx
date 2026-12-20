import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { taxRecordsFixture } from "../../__fixtures__/taxRecords";
import { TaxSourcesPanel } from "./TaxSourcesPanel";

describe("TaxSourcesPanel", () => {
  it("lists only the sources with records, one list row each", () => {
    render(
      <TaxSourcesPanel
        action={<button type="button">Add income</button>}
        records={taxRecordsFixture}
        taxYear="2026/27"
      />,
    );
    expect(screen.getByRole("heading", { name: "Income sources" })).toBeDefined();
    const rows = screen.getAllByRole("listitem");
    const sources = new Set(taxRecordsFixture.map((r) => r.source));
    expect(rows).toHaveLength(sources.size);
    for (const row of rows) {
      expect(row.hasAttribute("data-list-row")).toBe(true);
    }
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("shows no heading or intro on screen: the heading is for assistive technology only (A10)", () => {
    const { container } = render(<TaxSourcesPanel records={taxRecordsFixture} taxYear="2026/27" />);
    const heading = screen.getByRole("heading", { name: "Income sources" });
    // VisuallyHidden: a 1px clipped box.
    expect(heading.className).toContain("w_1px");
    expect(heading.className).toContain("pos_absolute");
    expect(screen.getByRole("region", { name: "Income sources" })).not.toBeNull();
    expect(container.textContent).not.toContain(
      "Your income in this tax year, by where it comes from.",
    );
  });

  it("puts the add action under the list, not in the heading row (P25)", () => {
    render(
      <TaxSourcesPanel
        action={<button type="button">Add income</button>}
        records={taxRecordsFixture}
        taxYear="2026/27"
      />,
    );
    const footer = screen.getByTestId("tax-sources-action");
    expect(footer.contains(screen.getByRole("button", { name: "Add income" }))).toBe(true);
    // The footer follows the list.
    const list = screen.getByRole("list");
    expect(list.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows each row's income less costs when there are several sources outside PAYE", () => {
    render(<TaxSourcesPanel records={taxRecordsFixture} taxYear="2026/27" />);
    expect(screen.getAllByText("a year, after expenses").length).toBeGreaterThan(1);
  });

  it("leaves the figure to the strip when there is one source outside PAYE", () => {
    const one = taxRecordsFixture.filter((r) => r.source === "self-employed");
    render(<TaxSourcesPanel records={one} taxYear="2026/27" />);
    expect(screen.getByTestId("tax-source-self-employed")).toBeDefined();
    expect(screen.queryByText("a year, after expenses")).toBeNull();
  });

  it("draws nothing when the year has no records and no BTL accounts", () => {
    const { container } = render(<TaxSourcesPanel records={[]} taxYear="2026/27" />);
    expect(container.innerHTML).toBe("");
  });

  it("surfaces BTL mortgage accounts as a rental income source even with no rental records", () => {
    render(
      <TaxSourcesPanel
        btlAccounts={[{ id: "btl-1", name: "Oak Street BTL mortgage" }]}
        records={[]}
        taxYear="2026/27"
      />,
    );
    expect(screen.getByRole("heading", { name: "Income sources" })).toBeDefined();
    expect(screen.getByText(/Oak Street BTL mortgage/)).toBeDefined();
    // One add action per place: rental income is added from the heading's "Add income" menu.
    expect(screen.queryByRole("button")).toBeNull();
  });
});
