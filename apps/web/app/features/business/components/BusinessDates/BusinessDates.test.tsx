import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ACME, TODAY } from "../../business.fixtures";
import { BusinessDates } from "./BusinessDates";
import type { BusinessDatesProps } from "./BusinessDates";

const show = (dates: BusinessDatesProps["dates"] = ACME.dates) => {
  const calls = {
    onOpen: vi.fn<BusinessDatesProps["onOpen"]>(),
    onDone: vi.fn<BusinessDatesProps["onDone"]>(),
    onStart: vi.fn<BusinessDatesProps["onStart"]>(),
  };
  render(
    <BusinessDates
      addDate={{ id: "a", label: "Add a date" }}
      dates={dates}
      today={TODAY}
      {...calls}
    />,
  );
  return { ...calls, user: userEvent.setup() };
};
const list = (name: string) => within(screen.getByRole("list", { name }));

describe("BusinessDates", () => {
  beforeEach(() => localStorage.clear());

  it("keeps what has passed, what is ahead and what is done apart", async () => {
    const { user } = show();
    expect(list("Not marked as done").getAllByRole("listitem")).toHaveLength(1);
    expect(list("Coming up").getByText(/^Due 4 Jan 2027/)).toBeDefined();
    await user.click(screen.getByRole("button", { name: /^Done/ }));
    expect(list("Done").getByText("Done 28 Oct 2026")).toBeDefined();
    expect(list("Done").queryByRole("button", { name: /^Mark as done/ })).toBeNull();
  });

  it("opens a date from its row, and marks it from its own button", async () => {
    const { user, onOpen, onDone } = show();
    await user.click(screen.getByRole("button", { name: "Mark as done: Company Tax Return" }));
    expect(onDone).toHaveBeenCalledExactlyOnceWith(ACME.dates[0]);
    expect(onOpen).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Company Tax Return" }));
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(ACME.dates[0]);
  });

  it("offers the common dates that are not there yet, and starts one", async () => {
    const { user, onStart } = show(ACME.dates.slice(1, 2));
    await user.click(screen.getByRole("button", { name: /^Common dates for a company/ }));
    const common = list("Common dates for a company");
    expect(common.queryByText("Confirmation statement")).toBeNull();
    expect(common.getByRole("link", { name: /^VAT Returns on GOV\.UK/ }).getAttribute("href")).toBe(
      "https://www.gov.uk/submit-vat-return",
    );
    await user.click(common.getByRole("button", { name: "Add VAT Return" }));
    expect(onStart.mock.lastCall?.[0]).toMatchObject({ name: "VAT Return", repeats: "quarterly" });
  });

  it("has the common dates open while there are none", () => {
    show([]);
    expect(screen.getByText("No dates coming up")).toBeDefined();
    expect(screen.getByRole("button", { name: "Add Confirmation statement" })).toBeDefined();
  });
});
