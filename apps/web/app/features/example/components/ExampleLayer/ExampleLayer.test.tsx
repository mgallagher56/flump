import { BackendError } from "@flump/api-client";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub, useFetcher } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { ExampleContext, useSaidNotSaved } from "~/hooks/useExample";
import type { ExampleShown } from "~/hooks/useExample";
import { reportExampleRefusal } from "~/services/exampleRefusal";
import { ExampleLayer } from "./ExampleLayer";

// The shared setup swaps the router's Form and hooks for stand-ins; these tests use the real ones.
vi.unmock("react-router");

const EXAMPLE: ExampleShown = { id: "mortgage", offered: ["renting", "mortgage"], details: [] };

const Page = () => {
  const saidNotSaved = useSaidNotSaved();
  const fetcher = useFetcher();
  return (
    <>
      <button type="button" onClick={() => saidNotSaved()}>
        Edit budget
      </button>
      <fetcher.Form action="/save" method="post">
        <button type="submit">Save plan</button>
      </fetcher.Form>
      <ExampleLayer example={EXAMPLE} />
    </>
  );
};

function show() {
  const switched = vi.fn();
  const Stub = createRoutesStub([
    { path: "/app/budget", Component: Page },
    { path: "/save", action: async () => null },
    {
      path: "/example",
      children: [
        {
          index: true,
          action: async ({ request }) => {
            switched(Object.fromEntries(await request.formData()));
            return null;
          },
        },
      ],
    },
  ]);
  render(
    <ExampleContext.Provider value={EXAMPLE}>
      <Stub initialEntries={["/app/budget?month=2026-12"]} />
    </ExampleContext.Provider>,
  );
  return switched;
}
const notice = () => screen.queryByRole("dialog", { name: "This is an example" }) !== null;

it("opens the notice from a button that would open a form in the page", () => {
  show();
  expect(notice()).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
  expect(notice()).toBe(true);
});

it("opens the notice when a form on the page is sent", async () => {
  show();
  fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
  await waitFor(() => expect(notice()).toBe(true));
});

it("opens the notice for a save the example refused, and for no other error", () => {
  show();
  act(() => reportExampleRefusal(new Error("offline")));
  expect(notice()).toBe(false);
  const refused = new BackendError("client", "/budget", 403);
  refused.code = "example_read_only";
  act(() => reportExampleRefusal(refused));
  expect(notice()).toBe(true);
});

it("switches example and says which page to come back to, with no notice", async () => {
  const switched = show();
  fireEvent.click(screen.getByRole("button", { name: "Renting" }));
  await waitFor(() =>
    expect(switched).toHaveBeenCalledWith({
      example: "renting",
      back: "/app/budget?month=2026-12",
    }),
  );
  expect(notice()).toBe(false);
});
