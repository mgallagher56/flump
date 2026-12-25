import { render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useHydrated } from "~/hooks/useHydrated";
import { VIEW_ACCESS_DRAFT_KEY } from "~/utils/userStorage";
import { useViewAccessDraft } from "./useViewAccessDraft";
import { keepViewAccessDraft } from "./viewAccessDraft";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const Page = ({ accessId }: { accessId: string | null }) => {
  const draft = useViewAccessDraft(accessId);
  return <p>{`${accessId ?? "give"}: ${draft ? draft.parts.join() : "nothing kept"}`}</p>;
};
/** Keyed as the routes key it: the server's drawing first, then the browser's own. */
const Keyed = ({ accessId }: { accessId: string | null }) => (
  <Page accessId={accessId} key={useHydrated() ? "browser" : "server"} />
);
const pages = () => (
  <RouterProvider
    router={createMemoryRouter(
      [
        { path: "/app/view-access/give", element: <Keyed accessId={null} /> },
        { path: "/app/view-access/a1", element: <Keyed accessId="a1" /> },
      ],
      { initialEntries: ["/app/view-access/give"] },
    )}
  />
);
const open = () => render(pages());
const DRAFT = { kind: "other", parts: ["pay"], taxYears: [], months: 3 } as const;

describe("useViewAccessDraft", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("gives nothing when nothing was kept", () => {
    open();
    expect(screen.getByText("give: nothing kept")).toBeTruthy();
  });

  it("gives back the ticks of a new access", async () => {
    keepViewAccessDraft({ ...DRAFT, parts: ["pay"], taxYears: [], accessId: null });
    open();
    expect(await screen.findByText("give: pay")).toBeTruthy();
  });

  it("draws what the server drew first, then the ticks, and drops them", async () => {
    keepViewAccessDraft({ ...DRAFT, parts: ["pay"], taxYears: [], accessId: null });
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(pages());
    expect(container.textContent).toBe("give: nothing kept");
    const onRecoverableError = vi.fn();
    render(pages(), { container, hydrate: true, onRecoverableError });
    expect(await screen.findByText("give: pay")).toBeTruthy();
    expect(onRecoverableError).not.toHaveBeenCalled();
    await waitFor(() => expect(window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY)).toBeNull());
  });

  it("goes on to the access that was being changed", async () => {
    keepViewAccessDraft({ ...DRAFT, parts: ["pay"], taxYears: [], accessId: "a1" });
    open();
    expect(await screen.findByText("a1: pay")).toBeTruthy();
  });
});
