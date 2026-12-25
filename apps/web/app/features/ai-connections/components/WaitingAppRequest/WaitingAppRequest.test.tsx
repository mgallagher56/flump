import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { McpConnectedApp } from "../McpConnectedAppsCard/McpConnectedAppsCard";
import { WaitingAppRequest } from "./WaitingAppRequest";
import type { WaitingAppRequestProps } from "./WaitingAppRequest";

const app = (over: Partial<McpConnectedApp> = {}): McpConnectedApp => ({
  id: "c1",
  clientId: "https://claude.example/oauth/client.json",
  clientName: "Claude",
  status: "pending",
  createdAt: "2026-12-21T09:05:00.000Z",
  lastUsedAt: null,
  ...over,
});

const show = (props: Partial<WaitingAppRequestProps> = {}) => {
  const onApprove = vi.fn(async () => undefined);
  render(<WaitingAppRequest apps={[app()]} sharesData onApprove={onApprove} {...props} />);
  return onApprove;
};

describe("WaitingAppRequest", () => {
  it.each([
    ["while the apps load", null],
    ["when none waits", [app({ status: "approved" }), app({ id: "c2", status: "revoked" })]],
  ])("shows nothing %s", (_name, apps) => {
    show({ apps });
    expect(screen.queryByTestId("waiting-app-request")).toBeNull();
  });

  it("names the app, warns to approve only your own, and approves after the confirm", async () => {
    const onApprove = show({ sharedNames: ["Budget"], sharesDetails: true });
    expect(screen.getByTestId("waiting-app-request").textContent).toContain(
      "Claude is waiting for your approval. It can read nothing until then. Approve it only if you have just connected it yourself.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Approve Claude" }));
    expect(onApprove).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toContain('"What AI can use": Budget.');
    expect(dialog.textContent).toContain("It will also see names and details.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(onApprove).toHaveBeenCalledWith("c1"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("points at What AI can use, with no Approve, while nothing is shared", () => {
    show({ sharesData: false });
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("link", { name: "Go to What AI can use" }).getAttribute("href")).toBe(
      "#ai-data-access",
    );
    expect(screen.getByText(/Turn on at least one item in What AI can use/)).toBeDefined();
  });

  it("sends the person to the list when several wait", () => {
    show({ apps: [app(), app({ id: "c2", clientName: null })] });
    expect(screen.getByText(/^2 AI apps are waiting/)).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("link", { name: "See the apps waiting" }).getAttribute("href")).toBe(
      "#connected-apps-card",
    );
  });
});
