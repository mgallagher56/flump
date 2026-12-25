import { act, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useHydrated } from "~/hooks/useHydrated";
import { VIEW_ACCESS_DRAFT_KEY } from "~/utils/userStorage";
import { useViewAccessDraft } from "./useViewAccessDraft";
import { keepViewAccessDraft } from "./viewAccessDraft";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const Page = ({ accessId }: { accessId: string | null }) => {
  const draft = useViewAccessDraft({
    personMark: "mark-a",
    accessId,
    ...(accessId === null && { accessIds: ["a1"] }),
  });
  return <p>{`${accessId ?? "give"}: ${draft ? draft.add.parts.join() : "nothing kept"}`}</p>;
};
/** Keyed as the routes key it: the server's drawing first, then the browser's own. */
const Keyed = ({ accessId }: { accessId: string | null }) => (
  <Page accessId={accessId} key={useHydrated() ? "browser" : "server"} />
);
const makeRouter = (at = "/app/view-access/give") =>
  createMemoryRouter(
    [
      { path: "/app/view-access/give", element: <Keyed accessId={null} key="give" /> },
      { path: "/app/view-access/a1", element: <Keyed accessId="a1" key="a1" /> },
    ],
    { initialEntries: [at] },
  );
const pages = () => <RouterProvider router={makeRouter()} />;
const open = (at?: string) => {
  const router = makeRouter(at);
  render(<RouterProvider router={router} />);
  return router;
};
const keep = (accessId: string | null, personMark = "mark-a") =>
  keepViewAccessDraft(
    {
      accessId,
      kind: "other",
      add: { parts: ["pay"], taxYears: [] },
      remove: { parts: [], taxYears: [] },
      months: 3,
    },
    personMark,
  );
const stored = () => window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY);

describe("useViewAccessDraft", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("gives nothing when nothing was kept", () => {
    open();
    expect(screen.getByText("give: nothing kept")).toBeTruthy();
  });

  it("gives back the ticks of a new access", async () => {
    keep(null);
    open();
    expect(await screen.findByText("give: pay")).toBeTruthy();
  });

  it("draws what the server drew first, then the ticks, and drops them", async () => {
    keep(null);
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(pages());
    expect(container.textContent).toBe("give: nothing kept");
    const onRecoverableError = vi.fn();
    render(pages(), { container, hydrate: true, onRecoverableError });
    expect(await screen.findByText("give: pay")).toBeTruthy();
    expect(onRecoverableError).not.toHaveBeenCalled();
    await waitFor(() => expect(stored()).toBeNull());
  });

  it("goes on to the access that was being changed, and keeps nothing behind", async () => {
    keep("a1");
    const router = open();
    expect(await screen.findByText("a1: pay")).toBeTruthy();
    expect(stored()).toBeNull();
    // Nor in the history entry, or reloading would tick them again.
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(screen.getByText("a1: pay")).toBeTruthy();
  });

  it("leaves ticks kept while the page is open for the visit after signing in", async () => {
    const router = open();
    keep(null);
    await act(() => router.navigate("/app/view-access/give?again"));
    expect(stored()).toContain("mark-a");
  });

  it("stays on the give page, and drops the ticks, when that access is gone", () => {
    keep("a2");
    const router = open();
    expect(screen.getByText("give: nothing kept")).toBeTruthy();
    expect(router.state.location.pathname).toBe("/app/view-access/give");
    expect(stored()).toBeNull();
  });

  it("drops what another person kept, unread", () => {
    keep(null, "mark-b");
    open();
    expect(screen.getByText("give: nothing kept")).toBeTruthy();
    expect(stored()).toBeNull();
  });

  it("drops ticks that belong to another page, without leaving a change page", () => {
    keep(null);
    const router = open("/app/view-access/a1");
    expect(screen.getByText("a1: nothing kept")).toBeTruthy();
    expect(router.state.location.pathname).toBe("/app/view-access/a1");
    expect(stored()).toBeNull();
  });
});
