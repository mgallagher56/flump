import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useViewAccessDraft } from "./useViewAccessDraft";
import { keepViewAccessDraft } from "./viewAccessDraft";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const Page = ({ accessId }: { accessId: string | null }) => {
  const draft = useViewAccessDraft(accessId);
  return <p>{`${accessId ?? "give"}: ${draft ? draft.parts.join() : "nothing kept"}`}</p>;
};
const open = () =>
  render(
    <RouterProvider
      router={createMemoryRouter(
        [
          { path: "/app/view-access/give", element: <Page accessId={null} /> },
          { path: "/app/view-access/a1", element: <Page accessId="a1" /> },
        ],
        { initialEntries: ["/app/view-access/give"] },
      )}
    />,
  );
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

  it("goes on to the access that was being changed", async () => {
    keepViewAccessDraft({ ...DRAFT, parts: ["pay"], taxYears: [], accessId: "a1" });
    open();
    expect(await screen.findByText("a1: pay")).toBeTruthy();
  });
});
