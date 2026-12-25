import { ToastProvider } from "@repo/ui";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { useLeaveViewed } from "./useLeaveViewed";
import type { ViewAccessActionData } from "./viewAccess";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const Page = ({ onLeft }: { onLeft: () => void }) => {
  const { leave, error } = useLeaveViewed(onLeft);
  return (
    <>
      <button onClick={() => leave({ id: "a1", name: "Alex" })} type="button">
        Leave
      </button>
      <p>{error}</p>
    </>
  );
};

const show = (answer: ViewAccessActionData) => {
  const onLeft = vi.fn();
  const sent: Array<Array<unknown>> = [];
  const router = createMemoryRouter([
    {
      path: "/",
      element: <Page onLeft={onLeft} />,
      action: async ({ request }: { request: Request }) => {
        sent.push([...(await request.formData())]);
        return answer;
      },
    },
  ]);
  render(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Leave" }));
  return { onLeft, sent, router };
};

describe("useLeaveViewed", () => {
  it("says whose finances are no longer seen, with no name in the address", async () => {
    const { onLeft, sent, router } = show({ ok: true, done: "left" });
    const shown = await screen.findByRole("list", { name: "Notifications" });
    expect(within(shown).getByText("You no longer see Alex's finances.")).toBeTruthy();
    // And in the live region a screen reader reads.
    await waitFor(() =>
      expect(screen.getAllByText(/You no longer see Alex's finances\./)).toHaveLength(2),
    );
    expect(onLeft).toHaveBeenCalledOnce();
    expect(sent).toEqual([
      [
        ["intent", "view-access-leave"],
        ["id", "a1"],
      ],
    ]);
    expect(JSON.stringify(router.state.location)).not.toContain("Alex");
  });

  it("says nothing of the kind when it did not work", async () => {
    const { onLeft } = show({ ok: false, problem: "other", error: "We could not stop it." });
    expect(await screen.findByText("We could not stop it.")).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Notifications" })).toBeNull();
    expect(onLeft).not.toHaveBeenCalled();
  });
});
