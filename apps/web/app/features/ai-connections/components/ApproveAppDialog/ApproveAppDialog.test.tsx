import { RECENT_LOGIN } from "@flump/copy/conflict";
import { CONNECTED_APPS } from "@flump/copy/connectAi";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { SignInAgainButtonProps } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import { recentLoginRequired } from "~/testUtils/recentLoginRequired";
import { ApproveAppDialog } from "./ApproveAppDialog";

vi.mock("~/features/settings/components/SignInAgainButton/SignInAgainButton", () => ({
  SignInAgainButton: (props: SignInAgainButtonProps) => (
    <button
      type="button"
      onClick={props.onCleared}
    >{`Sign in again to ${props.returnPath}`}</button>
  ),
}));

const APP = { id: "c1", clientName: "Claude" };
const press = () => fireEvent.click(screen.getByRole("button", { name: "Approve" }));

describe("ApproveAppDialog", () => {
  it("is closed with no app", () => {
    render(<ApproveAppDialog app={null} onApprove={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("stays open with a safe message on failure, and closes once approved", async () => {
    const onApprove = vi.fn(async (_id: string) => undefined);
    onApprove.mockRejectedValueOnce(new Error("internal detail"));
    const onClose = vi.fn();
    render(<ApproveAppDialog app={APP} onApprove={onApprove} onClose={onClose} />);
    press();
    expect((await screen.findByRole("alert")).textContent).toBe(CONNECTED_APPS.approveFailed);
    expect(onClose).not.toHaveBeenCalled();
    press();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onApprove).toHaveBeenLastCalledWith("c1");
  });

  it("offers signing in again only when the last sign-in is too old", async () => {
    const onApprove = vi
      .fn<(id: string) => Promise<void>>()
      .mockRejectedValueOnce(new Error(CONNECTED_APPS.needsData))
      .mockRejectedValueOnce(recentLoginRequired());
    render(<ApproveAppDialog app={APP} onApprove={onApprove} onClose={vi.fn()} />);
    press();
    expect((await screen.findByRole("alert")).textContent).toBe(CONNECTED_APPS.needsData);
    expect(screen.queryByRole("button", { name: /Sign in again/ })).toBeNull();
    press();
    expect(
      await screen.findByRole("button", {
        name: "Sign in again to /app/settings?tab=connect-ai",
      }),
    ).toBeDefined();
    expect(screen.getByRole("alert").textContent).toBe(RECENT_LOGIN);
  });
});
