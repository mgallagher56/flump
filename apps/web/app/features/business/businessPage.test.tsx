import type { BusinessOverviewResponse } from "@flump/api-contract";
import { SaveBusinessCostRequest } from "@flump/api-contract";
import { ToastProvider } from "@repo/ui";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRoutesStub, data } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";

/** The real page, hook and reload rule. Only the server's answers are made up. */
vi.mock("react-router", async () => await vi.importActual("react-router"));
interface Sent {
  intent: string | undefined;
  id: string | undefined;
  version: string | undefined;
  payload: unknown;
  /** The name of the receipt's file, or "remove". */
  receipt: string | undefined;
}
const server = vi.hoisted(() => ({
  load: vi.fn<() => object>(),
  act: vi.fn<(sent: Sent) => object>(),
}));
const receiptOf = vi.hoisted(() => (form: FormData) => {
  const file = form.get("receiptFile");
  return file instanceof File ? file.name : form.has("receiptClear") ? "remove" : undefined;
});
vi.mock("./business.server", () => ({
  loadBusiness: async () => server.load(),
  businessAction: async ({ request }: ActionFunctionArgs) => {
    const form = await request.formData();
    const read = (key: string) => form.get(key)?.toString();
    return server.act({
      intent: read("intent"),
      id: read("id"),
      version: read("version"),
      payload: JSON.parse(read("payload") ?? "null"),
      receipt: receiptOf(form),
    });
  },
}));

import HomeRoute, {
  action as homeAction,
  loader as homeLoader,
  shouldRevalidate as homeReload,
} from "~/routes/app.business";
import CostsRoute, {
  action as costsAction,
  loader as costsLoader,
  shouldRevalidate as costsReload,
} from "~/routes/app.business_.costs";
import DatesRoute, {
  action as datesAction,
  loader as datesLoader,
  shouldRevalidate as datesReload,
} from "~/routes/app.business_.dates";
import MoneyRoute, {
  action as moneyAction,
  loader as moneyLoader,
  shouldRevalidate as moneyReload,
} from "~/routes/app.business_.money-in";
import PaymentsRoute, {
  action as paymentsAction,
  loader as paymentsLoader,
  shouldRevalidate as paymentsReload,
} from "~/routes/app.business_.payments";
import PeopleRoute, {
  action as peopleAction,
  loader as peopleLoader,
  shouldRevalidate as peopleReload,
} from "~/routes/app.business_.people";
import { CONFLICT_MESSAGE } from "~/services/conflict";
import {
  ACME,
  ACME_SHARED,
  HOSTING,
  HOSTING_BILL,
  LAPTOP,
  NO_BUSINESS,
  PRIYA,
  SALES,
  SAM,
  TAX_RETURN,
  TODAY,
  VERSION,
} from "./business.fixtures";

const saved = () => ({ success: true });
const LATER = "2026-12-20T12:00:00.000Z";
const refused = (status: number, error: string, conflict?: boolean) =>
  data({ success: false, error, conflict }, { status });
const DOWN = "Flump is not answering.";

let page: BusinessOverviewResponse;
beforeEach(() => {
  localStorage.clear();
  page = ACME;
  server.act.mockReset();
  server.load.mockReset();
  server.load.mockImplementation(() => ({ ...page, today: TODAY }));
});

const ErrorPage = () => <p>The error page</p>;
const Nothing = () => null;
const SHELL = { ErrorBoundary: ErrorPage, HydrateFallback: Nothing };

// The forms load on first open. Reading their code here keeps that out of the first test's wait.
beforeAll(async () => {
  await import("./components/BusinessCostDialog/BusinessCostDialog");
  await import("./components/BusinessPaymentDialog/BusinessPaymentDialog");
  await import("./components/BusinessBalanceDialog/BusinessBalanceDialog");
  await import("./components/BusinessDateDialog/BusinessDateDialog");
  await import("./components/BusinessDoneDialog/BusinessDoneDialog");
  await import("./components/BusinessMoneyInDialog/BusinessMoneyInDialog");
  await import("./components/BusinessPersonDialog/BusinessPersonDialog");
  await import("./components/BusinessInviteDialog/BusinessInviteDialog");
});

const openAt = (at: string) => {
  const Stub = createRoutesStub([
    {
      ...SHELL,
      path: "/app/business",
      Component: HomeRoute,
      loader: homeLoader,
      action: homeAction,
      shouldRevalidate: homeReload,
    },
    {
      ...SHELL,
      path: "/app/business/costs",
      Component: CostsRoute,
      loader: costsLoader,
      action: costsAction,
      shouldRevalidate: costsReload,
    },
    {
      ...SHELL,
      path: "/app/business/payments",
      Component: PaymentsRoute,
      loader: paymentsLoader,
      action: paymentsAction,
      shouldRevalidate: paymentsReload,
    },
    {
      ...SHELL,
      path: "/app/business/money-in",
      Component: MoneyRoute,
      loader: moneyLoader,
      action: moneyAction,
      shouldRevalidate: moneyReload,
    },
    {
      ...SHELL,
      path: "/app/business/dates",
      Component: DatesRoute,
      loader: datesLoader,
      action: datesAction,
      shouldRevalidate: datesReload,
    },
    {
      ...SHELL,
      path: "/app/business/people",
      Component: PeopleRoute,
      loader: peopleLoader,
      action: peopleAction,
      shouldRevalidate: peopleReload,
    },
  ]);
  render(
    <ToastProvider>
      <Stub initialEntries={[at]} />
    </ToastProvider>,
  );
};
const open = async (heading = "Costs", at = "/app/business/costs") => {
  openAt(at);
  await screen.findByRole("heading", { level: 1, name: heading });
  return userEvent.setup();
};
const openHome = () => open("Acme Ltd", "/app/business");
const openPayments = () => open("Payments", "/app/business/payments");
const press = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const dialog = () => screen.queryByRole("dialog");
const add = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByTestId("business-add-cost"));
  await user.type(await screen.findByRole("textbox", { name: "What is it?" }), "Domain");
  await user.type(field("Amount"), "5");
};

describe("a save on the Business page", () => {
  it("names the business the first time, with no version", async () => {
    page = NO_BUSINESS;
    const user = await open("Business", "/app/business");
    await user.click(press("Name your business"));
    await user.type(await screen.findByRole("textbox", { name: "Business name" }), " Acme Ltd ");
    server.act.mockImplementation(() => {
      page = { ...ACME, costs: [], payments: [] };
      return saved();
    });
    await user.click(press("Save"));
    await screen.findByRole("heading", { level: 1, name: "Acme Ltd" });
    expect(dialog()).toBeNull();
    expect(server.act.mock.lastCall?.[0]).toEqual({
      intent: "save-business",
      id: undefined,
      version: undefined,
      payload: { name: "Acme Ltd" },
      receipt: undefined,
    });
  });

  it("keeps the form when the server is down, and sends the add again with the same key", async () => {
    const user = await open();
    await add(user);
    server.act.mockReturnValueOnce(refused(503, DOWN)).mockImplementation(saved);
    await user.click(press("Save"));
    expect(await screen.findByText(DOWN)).toBeDefined();
    expect(field("Amount")).toHaveProperty("value", "5");
    expect(server.load).toHaveBeenCalledTimes(1);
    await user.click(press("Save"));
    await waitFor(() => expect(dialog()).toBeNull());
    const [first, second] = server.act.mock.calls.map(([sent]) => sent);
    expect(first?.id).toBeTruthy();
    expect(second).toEqual(first);
    expect(SaveBusinessCostRequest.parse(second?.payload).name).toBe("Domain");

    await add(user);
    await user.click(press("Save"));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(server.act.mock.lastCall?.[0].id).not.toBe(first?.id);
  });

  it("keeps what was typed when the cost was changed somewhere else, and saves over the latest", async () => {
    const user = await open();
    await user.click(press("Hosting"));
    await user.type(await screen.findByRole("textbox", { name: "Note" }), "For the site");
    server.act.mockImplementationOnce(() => {
      const costs = ACME.costs.map((c) =>
        c.id === HOSTING ? { ...c, name: "Servers", updatedAt: LATER } : c,
      );
      page = { ...ACME, costs };
      return refused(412, CONFLICT_MESSAGE, true);
    });
    await user.click(press("Save"));
    await screen.findByText(CONFLICT_MESSAGE);
    expect(server.act.mock.lastCall?.[0].version).toBe(VERSION);
    expect(field("Note")).toHaveProperty("value", "For the site");
    expect(screen.getByRole("button", { name: "Servers", hidden: true })).toBeDefined();
    server.act.mockImplementation(saved);
    await user.click(press("Save"));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(server.act.mock.lastCall?.[0]).toMatchObject({ id: HOSTING, version: LATER });
  });

  it("starts the business again when it was removed while its name was being changed", async () => {
    const user = await openHome();
    await user.click(press("Edit name"));
    server.act.mockImplementationOnce(() => {
      page = NO_BUSINESS;
      return refused(412, CONFLICT_MESSAGE, true);
    });
    await user.click(press("Save"));
    await screen.findByText(CONFLICT_MESSAGE);
    server.act.mockImplementation(saved);
    await user.click(press("Save"));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(server.act.mock.calls.map(([sent]) => sent.version)).toEqual([VERSION, undefined]);
  });

  it("keeps an add's key after its form is closed, and takes a new one once it is known used", async () => {
    const user = await open();
    await add(user);
    server.act.mockReturnValueOnce(refused(503, DOWN));
    await user.click(press("Save"));
    await screen.findByText(DOWN);
    await user.click(press("Cancel"));
    await add(user);
    expect(screen.queryByText(DOWN)).toBeNull();
    server.act.mockReturnValueOnce(
      data({ success: false, error: "Refused", keyUsed: true }, { status: 422 }),
    );
    await user.click(press("Save"));
    await screen.findByText("Refused");
    // The new key is kept in its turn when its answer is lost.
    server.act.mockReturnValueOnce(refused(503, DOWN));
    await user.click(press("Save"));
    await screen.findByText(DOWN);
    server.act.mockImplementation(saved);
    await user.click(press("Save"));
    await waitFor(() => expect(dialog()).toBeNull());
    const [first, second, third, fourth] = server.act.mock.calls.map(([sent]) => sent.id);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
    expect(fourth).toBe(third);
  });

  it("keeps the form until its save is answered", async () => {
    const user = await open();
    await add(user);
    const answer = Promise.withResolvers<object>();
    server.act.mockReturnValueOnce(answer.promise);
    await user.click(press("Save"));
    await user.keyboard("{Escape}");
    expect(press("Cancel")).toHaveProperty("disabled", true);
    expect(field("Amount")).toHaveProperty("value", "5");
    answer.resolve(refused(503, DOWN));
    expect(await screen.findByText(DOWN)).toBeDefined();
  });

  it("asks before it deletes, and says on the page when an edit's cost has gone", async () => {
    const user = await open();
    await user.click(press("Hosting"));
    await user.click(await screen.findByRole("button", { name: "Delete cost" }));
    expect(screen.getByRole("alertdialog", { name: "Delete Hosting?" })).toBeDefined();
    expect(server.act).not.toHaveBeenCalled();
    await user.click(press("Cancel"));

    await user.click(press("Hosting"));
    server.act.mockImplementation(() => {
      page = { ...ACME, costs: ACME.costs.filter((c) => c.id !== HOSTING) };
      return refused(404, "Refused");
    });
    await user.click(press("Save"));
    expect(await screen.findByText("Refused")).toBeDefined();
    expect(dialog()).toBeNull();
  });

  it("deletes a cost", async () => {
    const user = await open();
    await user.click(press("Hosting"));
    await user.click(await screen.findByRole("button", { name: "Delete cost" }));
    server.act.mockImplementation(() => {
      page = { ...ACME, costs: ACME.costs.filter((c) => c.id !== HOSTING) };
      return saved();
    });
    await user.click(await screen.findByRole("button", { name: "Delete cost" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Hosting" })).toBeNull());
    expect(server.act.mock.lastCall?.[0]).toMatchObject({ intent: "delete-cost", id: HOSTING });
    expect((await screen.findAllByText("Cost deleted")).length).toBeGreaterThan(0);
  });
});

const PDF = new File(["%PDF"], "bill.pdf", { type: "application/pdf" });
const addPayment = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByTestId("business-add-payment"));
  await screen.findByRole("dialog");
  await user.type(field("What was it for?"), "Domain");
  await user.type(field("Amount"), "5");
};

describe("an add whose answer was lost", () => {
  it("keeps its key on another page of the business", async () => {
    const user = await open();
    await add(user);
    server.act.mockReturnValueOnce(refused(503, DOWN));
    await user.click(press("Save"));
    await screen.findByText(DOWN);
    cleanup();
    await open();
    await add(user);
    server.act.mockImplementation(saved);
    await user.click(press("Save"));
    await waitFor(() => expect(dialog()).toBeNull());
    const [first, second] = server.act.mock.calls.map(([sent]) => sent.id);
    expect(first).toBeTruthy();
    expect(second).toBe(first);
  });
});

describe("the add button's links", () => {
  it.each([
    ["Costs", "/app/business/costs?add=1", "Add a cost"],
    ["Payments", "/app/business/payments?add=1", "Add a payment"],
  ])("open the form on %s", async (heading, at, form) => {
    openAt(at);
    expect(await screen.findByRole("dialog", { name: form })).toBeDefined();
    expect(screen.getByRole("heading", { level: 1, name: heading, hidden: true })).toBeDefined();
  });

  it("ask for the business's name first when it has none", async () => {
    page = NO_BUSINESS;
    openAt("/app/business/costs?add=1");
    expect(await screen.findByRole("dialog", { name: "Name your business" })).toBeDefined();
  });
});

describe("a payment on the Business page", () => {
  it("sends an add and its receipt again with the same key, and the next with a new one", async () => {
    const user = await openPayments();
    await addPayment(user);
    await user.upload(screen.getByLabelText("Upload a file"), PDF);
    await screen.findByText("bill.pdf");
    server.act.mockReturnValueOnce(refused(503, DOWN)).mockImplementation(saved);
    await user.click(press("Save"));
    await screen.findByText(DOWN);
    await user.click(press("Save"));
    await waitFor(() => expect(dialog()).toBeNull());
    await addPayment(user);
    await user.click(press("Save"));
    await waitFor(() => expect(dialog()).toBeNull());
    const [first, second, next] = server.act.mock.calls.map(([sent]) => sent);
    expect(first).toMatchObject({ intent: "add-payment", receipt: "bill.pdf" });
    expect(second).toEqual(first);
    expect(next?.id).not.toBe(first?.id);
  });

  it("says on the page when the payment was saved and its receipt was not", async () => {
    const user = await openPayments();
    await user.click(press("Laptop"));
    await screen.findByRole("dialog");
    server.act.mockReturnValueOnce({ success: true, receiptError: "Not the receipt" });
    await user.click(press("Save"));
    expect(await screen.findByText("Not the receipt")).toBeDefined();
    expect(screen.getAllByText("Payment saved. Check its receipt.").length).toBeGreaterThan(0);
    expect(screen.queryByText("Payment saved")).toBeNull();
    expect(dialog()).toBeNull();
    await user.click(press("Laptop"));
    await screen.findByRole("dialog");
    server.act.mockReturnValueOnce({ success: true, plusPrompt: "receipts" });
    await user.click(press("Save"));
    expect(await screen.findByTestId("plus-prompt")).toBeDefined();
    expect(screen.queryByText("Not the receipt")).toBeNull();
    expect(server.act.mock.lastCall?.[0]).toMatchObject({ id: LAPTOP, version: VERSION });
  });

  it("takes a receipt off, and deletes a payment once asked again", async () => {
    const user = await openPayments();
    server.act.mockImplementation(saved);
    await user.click(press("December hosting"));
    await screen.findByRole("dialog");
    await user.click(press("Remove receipt"));
    await user.click(press("Save"));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(server.act.mock.lastCall?.[0]).toMatchObject({ id: HOSTING_BILL, receipt: "remove" });
    await user.click(press("December hosting"));
    await screen.findByRole("dialog");
    await user.click(press("Delete payment"));
    server.act.mockImplementation(() => {
      page = { ...ACME, payments: ACME.payments.filter((p) => p.id !== HOSTING_BILL) };
      return saved();
    });
    await user.click(press("Delete payment"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(server.act.mock.lastCall?.[0]).toMatchObject({
      intent: "delete-payment",
      id: HOSTING_BILL,
    });
  });

  it("closes the form and says so on the page once nothing is left to mark", async () => {
    const user = await openPayments();
    await user.click(press("Mark as paid back"));
    await screen.findByRole("dialog");
    server.act.mockImplementationOnce(() => {
      page = { ...ACME, payments: ACME.payments.slice(2) };
      return refused(409, "Refused");
    });
    await user.click(press("Mark as paid back"));
    expect(await screen.findByText("Refused")).toBeDefined();
    await waitFor(() => expect(dialog()).toBeNull());
  });

  it("marks what is owed as paid back, and starts from the latest after a refusal", async () => {
    const user = await openPayments();
    await user.click(press("Mark as paid back"));
    server.act.mockImplementationOnce(() => {
      page = { ...ACME, payments: ACME.payments.filter((p) => p.id !== HOSTING_BILL) };
      return refused(409, "Refused");
    });
    await user.click(press("Mark as paid back"));
    await screen.findByText("Refused");
    expect(screen.getByText("£600.00 for 1 payment")).toBeDefined();
    server.act.mockImplementation(saved);
    await user.click(press("Mark as paid back"));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(server.act.mock.calls.map(([sent]) => sent.payload)).toEqual([
      { paymentIds: [HOSTING_BILL, LAPTOP], total: 604.6, repaidOn: TODAY },
      { paymentIds: [LAPTOP], total: 600, repaidOn: TODAY },
    ]);
  });
});

describe("dates, money in and the balance", () => {
  it("adds one of the common dates, and gives the next one a new key", async () => {
    const user = await open("Dates", "/app/business/dates");
    await user.click(press("Common dates for a company"));
    await user.click(press("Add VAT Return"));
    await screen.findByRole("dialog");
    expect(field("What is due?")).toHaveProperty("value", "VAT Return");
    fireEvent.change(screen.getByLabelText(/^Date it is due/), { target: { value: "2027-02-07" } });
    server.act.mockImplementation(saved);
    await user.click(press("Save"));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(server.act.mock.lastCall?.[0]).toMatchObject({
      intent: "add-date",
      payload: { name: "VAT Return", dueOn: "2027-02-07", repeats: "quarterly" },
    });
    await user.click(press("Add PAYE payment"));
    await screen.findByRole("dialog");
    fireEvent.change(screen.getByLabelText(/^Date it is due/), { target: { value: "2027-01-22" } });
    await user.click(press("Save"));
    await waitFor(() => expect(server.act).toHaveBeenCalledTimes(2));
    const [first, second] = server.act.mock.calls.map(([sent]) => sent.id);
    expect(first).toBeTruthy();
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
  });

  it("marks a date as done over the latest when it was changed somewhere else", async () => {
    const elsewhere = {
      name: "Tax return",
      notes: "Ask Sam",
      repeats: "quarterly" as const,
      updatedAt: LATER,
    };
    const user = await openHome();
    await user.click(press("Mark as done: Company Tax Return"));
    await screen.findByRole("dialog");
    server.act.mockImplementationOnce(() => {
      const dates = ACME.dates.map((d) => (d.id === TAX_RETURN ? { ...d, ...elsewhere } : d));
      page = { ...ACME, dates };
      return refused(412, CONFLICT_MESSAGE, true);
    });
    await user.click(press("Mark as done"));
    await screen.findByText(CONFLICT_MESSAGE);
    server.act.mockImplementation(saved);
    await user.click(press("Mark as done"));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(server.act.mock.calls.map(([sent]) => [sent.intent, sent.id, sent.version])).toEqual([
      ["update-date", TAX_RETURN, VERSION],
      ["update-date", TAX_RETURN, LATER],
    ]);
    // Nothing the form does not show goes back to what it was.
    expect(server.act.mock.lastCall?.[0].payload).toEqual({
      name: "Tax return",
      notes: "Ask Sam",
      repeats: "quarterly",
      dueOn: "2027-03-20",
      doneOn: TODAY,
    });
  });

  it("asks about a deleted record by its latest name", async () => {
    const user = await open("Money in", "/app/business/money-in");
    await user.click(press("App sales"));
    await screen.findByRole("dialog");
    server.act.mockImplementationOnce(() => {
      const moneyIn = ACME.moneyIn.map((m) =>
        m.id === SALES ? { ...m, name: "Renamed", updatedAt: LATER } : m,
      );
      page = { ...ACME, moneyIn };
      return refused(412, CONFLICT_MESSAGE, true);
    });
    await user.click(press("Save"));
    await screen.findByText(CONFLICT_MESSAGE);
    await user.click(press("Delete money in"));
    expect(await screen.findByText("Delete Renamed?")).toBeDefined();
  });

  it("asks before money in is deleted", async () => {
    const user = await open("Money in", "/app/business/money-in");
    await user.click(press("App sales"));
    await user.click(await screen.findByRole("button", { name: "Delete money in" }));
    await screen.findByText("Delete App sales?");
    server.act.mockImplementation(() => {
      page = { ...ACME, moneyIn: ACME.moneyIn.filter((m) => m.id !== SALES) };
      return saved();
    });
    await user.click(press("Delete money in"));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(server.act.mock.lastCall?.[0]).toMatchObject({ intent: "delete-money-in", id: SALES });
  });

  it("saves the balance with the business's version, and says on the page when that has gone", async () => {
    const user = await openHome();
    await user.click(press("Update balance"));
    await user.type(await screen.findByRole("textbox", { name: "Balance" }), "250");
    server.act.mockImplementationOnce(() => {
      page = NO_BUSINESS;
      return refused(404, "Refused");
    });
    await user.click(press("Save"));
    await screen.findByRole("heading", { level: 1, name: "Business" });
    expect(dialog()).toBeNull();
    expect(screen.getByText("Refused")).toBeDefined();
    expect(server.act.mock.lastCall?.[0]).toMatchObject({
      intent: "save-balance",
      version: VERSION,
      payload: { balance: { amount: 250, date: TODAY } },
    });
  });
});

const openPeople = () => open("People", "/app/business/people");
const lastSent = () => server.act.mock.lastCall?.[0];

describe("the people in a business", () => {
  beforeEach(() => {
    page = ACME_SHARED;
    server.act.mockImplementation(saved);
  });

  it("adds, changes and removes somebody", async () => {
    const user = await openPeople();
    await user.click(screen.getByTestId("business-add-person"));
    await user.type(await screen.findByRole("textbox", { name: "Name" }), "Lee");
    await user.click(press("Save"));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(lastSent()).toMatchObject({
      intent: "add-person",
      payload: { name: "Lee", role: "director" },
    });
    expect(lastSent()?.id).toBeTruthy();

    await user.click(press("Priya"));
    await user.type(await screen.findByRole("textbox", { name: "Name" }), " B");
    await user.click(press("Save"));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(lastSent()).toMatchObject({ intent: "update-person", id: PRIYA, version: VERSION });

    await user.click(press("Priya"));
    await user.click(await screen.findByRole("button", { name: "Remove" }));
    expect(screen.getByRole("alertdialog", { name: "Remove Priya?" }).textContent).toContain(
      "stop seeing the business",
    );
    await user.click(press("Remove"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(lastSent()).toMatchObject({ intent: "delete-person", id: PRIYA });
  });

  it("closes the invitation once they have joined", async () => {
    const user = await openPeople();
    await user.click(press("Invite: Sam"));
    server.act.mockImplementation(() => {
      page = {
        ...ACME_SHARED,
        people: ACME_SHARED.people.map((p) => (p.id === SAM ? { ...p, joinedAt: LATER } : p)),
      };
      return saved();
    });
    await user.click(await screen.findByRole("button", { name: "Make a link" }));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(lastSent()).toMatchObject({ intent: "create-invitation", id: SAM });
  });

  it("asks for the owner's name before handing over", async () => {
    page = { ...ACME_SHARED, business: ACME.business };
    const user = await openPeople();
    await user.click(press("Hand over: Priya"));
    expect(screen.getByRole("dialog", { name: "Your name in the business" })).toBeDefined();
    await user.type(field("Name"), "Alex");
    await user.click(press("Save"));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(lastSent()).toMatchObject({
      intent: "save-business",
      version: VERSION,
      payload: { name: "Acme Ltd", ownerName: "Alex" },
    });
  });

  it("hands over, and offers a new sign-in when it needs one", async () => {
    const user = await openPeople();
    await user.click(press("Hand over: Priya"));
    server.act.mockReturnValueOnce(
      data({ success: false, error: "Sign in first", signInAgain: true }, { status: 403 }),
    );
    await user.click(press("Hand over"));
    expect(await screen.findByText("Sign in first")).toBeDefined();
    expect(press("Sign in again")).toBeDefined();
    await user.click(press("Hand over"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(lastSent()).toMatchObject({ intent: "hand-over", id: PRIYA });
  });

  it("closes the business by the name that was shown, once it is typed out", async () => {
    const user = await openPeople();
    await user.click(press("Close the business"));
    const question = await screen.findByRole("alertdialog", { name: "Close Acme Ltd?" });
    await user.type(within(question).getByRole("textbox"), "close");
    server.act.mockImplementation(() => {
      page = NO_BUSINESS;
      return saved();
    });
    await user.click(within(question).getByRole("button", { name: "Close the business" }));
    expect(await screen.findByRole("button", { name: "Name your business" })).toBeDefined();
    expect(lastSent()).toMatchObject({ intent: "close-business", payload: { name: "Acme Ltd" } });
  });

  it("asks again about the name it has now, when it was renamed meanwhile", async () => {
    const user = await openPeople();
    await user.click(press("Close the business"));
    const question = await screen.findByRole("alertdialog", { name: "Close Acme Ltd?" });
    await user.type(within(question).getByRole("textbox"), "close");
    server.act.mockImplementationOnce(() => {
      page = { ...ACME_SHARED, business: { ...ACME_SHARED.business, name: "Beta Ltd" } };
      return refused(409, "Renamed");
    });
    await user.click(within(question).getByRole("button", { name: "Close the business" }));
    const again = await screen.findByRole("alertdialog", { name: "Close Beta Ltd?" });
    expect(within(again).getByText("Renamed")).toBeDefined();
    await user.click(within(again).getByRole("button", { name: "Close the business" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(lastSent()).toMatchObject({ intent: "close-business", payload: { name: "Beta Ltd" } });
  });

  it("does not turn a rename into a new business for somebody who was removed", async () => {
    page = { ...ACME_SHARED, access: { role: "director", memberId: PRIYA } };
    const user = await openHome();
    await user.click(press("Edit name"));
    await user.type(await screen.findByRole("textbox"), " 2");
    server.act.mockImplementationOnce(() => {
      page = NO_BUSINESS;
      return refused(412, "Changed", true);
    });
    await user.click(press("Save"));
    expect(await screen.findByText("Changed")).toBeDefined();
    expect(dialog()).toBeNull();
  });

  it("opens no form to add somebody for anyone but the owner", async () => {
    page = { ...ACME_SHARED, access: { role: "director", memberId: PRIYA } };
    await open("People", "/app/business/people?add=1");
    expect(dialog()).toBeNull();
    cleanup();
    page = ACME_SHARED;
    openAt("/app/business/people?add=1");
    expect(await screen.findByRole("dialog", { name: "Add a person" })).toBeDefined();
  });

  it("writes amounts in the business's currency, not the reader's", async () => {
    page = { ...ACME_SHARED, currency: "EUR" };
    await openPayments();
    expect(screen.getAllByText(/€600\.00/).length).toBeGreaterThan(0);
  });

  it("does not offer to remove somebody who has left already", async () => {
    page = {
      ...ACME_SHARED,
      people: ACME_SHARED.people.map((p) =>
        p.id === PRIYA ? { ...p, joinedAt: null, left: true } : p,
      ),
    };
    const user = await openPeople();
    await user.click(press("Priya"));
    expect(await screen.findByRole("dialog", { name: "Edit person" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("lets somebody else leave, and a bookkeeper not rename it", async () => {
    page = { ...ACME_SHARED, access: { role: "bookkeeper", memberId: SAM } };
    const user = await openPeople();
    expect(screen.queryByTestId("business-add-person")).toBeNull();
    await user.click(press("Leave"));
    const question = await screen.findByRole("alertdialog", { name: "Leave this business?" });
    await user.click(within(question).getByRole("button", { name: "Leave" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(lastSent()).toMatchObject({ intent: "leave-business" });
    cleanup();
    await openHome();
    expect(screen.queryByRole("button", { name: "Edit name" })).toBeNull();
  });

  it("marks what one person is owed as paid back, and nothing of the others", async () => {
    const user = await openPayments();
    await user.click(press("Mark as paid back to Priya"));
    expect(screen.getByText("£600.00 for 1 payment")).toBeDefined();
    await user.click(press("Mark as paid back"));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(lastSent()).toMatchObject({
      intent: "repay-payments",
      payload: { paymentIds: [LAPTOP], total: 600 },
    });
  });
});
