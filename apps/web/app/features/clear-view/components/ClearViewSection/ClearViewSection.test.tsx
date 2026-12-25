import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { ClearViewLines, ClearViewSection } from "./ClearViewSection";

const savings = { id: "a", name: "Savings", note: "Your 50% share", amount: "£2,500" };
const total = { id: "total", name: "Total", amount: "£2,500" };

describe("ClearViewSection", () => {
  it("names its list by its heading and puts the total last", () => {
    render(
      <ClearViewSection action={<a href="/app/accounts">Update</a>} title="What you own">
        {(headingId) => <ClearViewLines labelledBy={headingId} lines={[savings]} total={total} />}
      </ClearViewSection>,
    );
    const section = screen.getByRole("region", { name: "What you own" });
    expect(within(section).getByRole("link", { name: "Update" })).toBeTruthy();
    const lines = within(within(section).getByRole("list", { name: "What you own" }));
    expect(lines.getAllByRole("listitem").map((line) => line.textContent)).toEqual([
      "SavingsYour 50% share £2,500",
      "Total £2,500",
    ]);
  });
});
