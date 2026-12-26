import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { datesBody } from "../../bodies/dates";
import { moneyInBody } from "../../bodies/moneyIn";
import { paymentsBody } from "../../bodies/payments";
import { peopleBody } from "../../bodies/people";
import { ACME, IDLE, TODAY } from "../../business.fixtures";
import { BusinessView } from "./BusinessView";
import type { BusinessViewProps } from "./BusinessView";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const BODIES = {
  payments: paymentsBody,
  "money-in": moneyInBody,
  dates: datesBody,
  people: peopleBody,
};
const bodyOf = (page: BusinessViewProps["page"]) =>
  page === "home" || page === "costs" ? undefined : BODIES[page];

const show = (page: BusinessViewProps["page"], over: Partial<BusinessViewProps> = {}) => {
  const save = vi.fn<BusinessViewProps["save"]>();
  render(
    <MemoryRouter>
      <BusinessView
        {...ACME}
        body={bodyOf(page)}
        currency="GBP"
        page={page}
        save={save}
        state={IDLE}
        today={TODAY}
        {...over}
      />
    </MemoryRouter>,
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
    show("home");
    expect(screen.getByText("£1,454.60")).toBeDefined();
    expect(screen.getByText("£121.22 a month, from 3 costs")).toBeDefined();
  });

  it("lists what is active, soonest first, with the business's share of each", () => {
    show("costs");
    expect(rowsOf("Active costs")).toEqual([
      expect.stringMatching(/^HostingPaid to Railway, next due 3 Jan 2027.*£4\.60.*a month$/),
      expect.stringMatching(/^SoftwareNext due 13 Jan 2027, 60% of £180\.00.*£108\.00.*a month$/),
      expect.stringMatching(/^Insurance.*£103\.40.*a year$/),
      expect.stringMatching(/^Usage.*Varies.*pay as you go$/),
    ]);
  });

  it("keeps planned and ended costs apart", async () => {
    const { user } = show("costs");
    expect(rowsOf("Planned costs")).toEqual([
      expect.stringMatching(/^App storePaid to Apple, priced at (US)?\$99\.00.*£75\.00.*a year$/),
    ]);
    expect(screen.queryByRole("button", { name: "Old host" })).toBeNull();
    await user.click(screen.getByRole("button", { name: /^Ended costs/ }));
    expect(rowsOf("Ended costs")).toEqual([expect.stringMatching(/^Old host.*£5\.00/)]);
  });

  it("shows on Home what is owed and the next dates, soonest first, and no cost without one", () => {
    show("home");
    expect(rowsOf("Owed back to you")).toEqual([expect.stringContaining("£604.60")]);
    expect(rowsOf("Coming up")).toEqual([
      expect.stringMatching(/^Hosting/),
      expect.stringMatching(/^Software/),
    ]);
    expect(screen.queryByRole("list", { name: "Active costs" })).toBeNull();
    expect(screen.queryByRole("list", { name: "All payments" })).toBeNull();
  });

  it("shows on Home what is in the bank and how long the regular costs are covered", () => {
    show("home");
    expect(rowsOf("In the bank")).toEqual([
      expect.stringMatching(/^Balance todayYou typed £1,000\.00 for 1 Dec 2026.*£1,700\.20/),
      expect.stringMatching(/^Regular costs it covers.*8.7 months$/),
    ]);
    // The one that has passed comes first, and one that is done is not there.
    expect(rowsOf("Dates")).toEqual([
      expect.stringMatching(/^Company Tax ReturnWas due 20 Dec 2026, every year/),
      expect.stringMatching(
        /^Confirmation statementDue 4 Jan 2027, every year\. Last done 2 Jan 2026/,
      ),
    ]);
  });

  it("heads each page with its own name, and only Home with the company's", () => {
    for (const [page, heading] of [
      ["home", "Acme Ltd"],
      ["costs", "Costs"],
      ["payments", "Payments"],
      ["money-in", "Money in"],
      ["dates", "Dates"],
    ] as const) {
      show(page);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(heading);
      expect(screen.queryByRole("button", { name: "Edit name" }) !== null).toBe(page === "home");
      cleanup();
    }
  });

  it("starts with a name on every page, then says where costs will go", () => {
    for (const page of ["home", "costs", "payments", "money-in", "dates"] as const) {
      show(page, { business: null, costs: [], payments: [], dates: [], moneyIn: [] });
      expect(screen.getByRole("heading", { level: 1, name: "Business" })).toBeDefined();
      expect(screen.getByRole("button", { name: "Name your business" })).toBeDefined();
      expect(screen.queryByRole("button", { name: /^Add a/ })).toBeNull();
      cleanup();
    }
    for (const page of ["home", "costs"] as const) {
      show(page, { costs: [] });
      expect(screen.getByText("No active costs")).toBeDefined();
      expect(screen.queryByText("Regular costs a year")).toBeNull();
      cleanup();
    }
  });
});
