import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ACME, IDLE, TODAY } from "../../business.fixtures";
import { BusinessView } from "./BusinessView";
import type { BusinessViewProps } from "./BusinessView";

const show = (over: Partial<BusinessViewProps> = {}) => {
  const save = vi.fn<BusinessViewProps["save"]>();
  render(
    <BusinessView {...ACME} currency="GBP" save={save} state={IDLE} today={TODAY} {...over} />,
  );
  return { save, user: userEvent.setup() };
};
const rowsOf = (name: string) =>
  within(screen.getByRole("list", { name }))
    .getAllByRole("listitem")
    .map((row) => row.textContent);

describe("BusinessView", () => {
  beforeEach(() => localStorage.clear());

  it("adds up the active monthly and yearly costs only", () => {
    show();
    expect(screen.getByText("£1,454.60")).toBeDefined();
    expect(screen.getByText("£121.22 a month, from 3 costs")).toBeDefined();
  });

  it("lists what is active, soonest first, with the business's share of each", () => {
    show();
    expect(rowsOf("Costs")).toEqual([
      expect.stringMatching(/^HostingPaid to Railway, next due 3 Jan 2027.*£4\.60.*a month$/),
      expect.stringMatching(/^SoftwareNext due 13 Jan 2027, 60% of £180\.00.*£108\.00.*a month$/),
      expect.stringMatching(/^Insurance.*£103\.40.*a year$/),
      expect.stringMatching(/^Usage.*Varies.*pay as you go$/),
    ]);
  });

  it("keeps planned and ended costs apart", async () => {
    const { user } = show();
    expect(rowsOf("Planned costs")).toEqual([
      expect.stringMatching(/^App storePaid to Apple, priced at (US)?\$99\.00.*£75\.00.*a year$/),
    ]);
    expect(screen.queryByRole("button", { name: "Old host" })).toBeNull();
    await user.click(screen.getByRole("button", { name: /^Ended costs/ }));
    expect(rowsOf("Ended costs")).toEqual([expect.stringMatching(/^Old host.*£5\.00/)]);
  });

  it("starts with a name, then says where costs will go", () => {
    show({ business: null, costs: [] });
    expect(screen.getByRole("button", { name: "Name your business" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Add a cost" })).toBeNull();
    cleanup();
    show({ costs: [] });
    expect(screen.getByText("No active costs")).toBeDefined();
    expect(screen.queryByText("Regular costs a year")).toBeNull();
  });
});
