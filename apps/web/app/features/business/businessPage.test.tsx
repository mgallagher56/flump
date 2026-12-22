import type { BusinessOverviewResponse } from "@flump/api-contract";
import { SaveBusinessCostRequest } from "@flump/api-contract";
import { ToastProvider } from "@repo/ui";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRoutesStub, data } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

/** The real page, hook and reload rule. Only the server's answers are made up. */
vi.mock("react-router", async () => await vi.importActual("react-router"));
interface Sent {
  intent: string | undefined;
  id: string | undefined;
  version: string | undefined;
  payload: unknown;
}
const server = vi.hoisted(() => ({
  load: vi.fn<() => object>(),
  act: vi.fn<(sent: Sent) => object>(),
}));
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
    });
  },
}));

import BusinessRoute, { action, loader, shouldRevalidate } from "~/routes/app.business";
import { CONFLICT_MESSAGE } from "~/services/conflict";
import { ACME, HOSTING, TODAY, VERSION } from "./business.fixtures";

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

const open = async (heading = "Acme Ltd") => {
  const Stub = createRoutesStub([
    {
      path: "/app/business",
      Component: BusinessRoute,
      ErrorBoundary: ErrorPage,
      HydrateFallback: Nothing,
      loader,
      action,
      shouldRevalidate,
    },
  ]);
  render(
    <ToastProvider>
      <Stub initialEntries={["/app/business"]} />
    </ToastProvider>,
  );
  await screen.findByRole("heading", { level: 1, name: heading });
  return userEvent.setup();
};
const press = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const dialog = () => screen.queryByRole("dialog");
const add = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByTestId("business-add-cost"));
  await user.type(field("What is it?"), "Domain");
  await user.type(field("Amount"), "5");
};

describe("a save on the Business page", () => {
  it("names the business the first time, with no version", async () => {
    page = { business: null, costs: [] };
    const user = await open("Business");
    await user.click(press("Name your business"));
    await user.type(field("Business name"), " Acme Ltd ");
    server.act.mockImplementation(() => {
      page = { ...ACME, costs: [] };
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
    await user.type(field("Note"), "For the site");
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
    const user = await open();
    await user.click(press("Edit name"));
    server.act.mockImplementationOnce(() => {
      page = { business: null, costs: [] };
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
    await user.click(press("Delete cost"));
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
    await user.click(press("Delete cost"));
    server.act.mockImplementation(() => {
      page = { ...ACME, costs: ACME.costs.filter((c) => c.id !== HOSTING) };
      return saved();
    });
    await user.click(press("Delete cost"));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Hosting" })).toBeNull());
    expect(server.act.mock.lastCall?.[0]).toMatchObject({ intent: "delete-cost", id: HOSTING });
    expect((await screen.findAllByText("Cost deleted")).length).toBeGreaterThan(0);
  });
});
