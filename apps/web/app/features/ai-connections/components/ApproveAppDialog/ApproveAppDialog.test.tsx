import { CONNECTED_APPS } from "@flump/copy/connectAi";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ApproveAppDialog } from "./ApproveAppDialog";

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
});
