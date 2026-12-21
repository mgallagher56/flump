import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { CONNECTED_APPS_COPY, formatWhen, McpConnectedAppsCard } from "./McpConnectedAppsCard";
import type { McpConnectedApp, McpConnectedAppsCardProps } from "./McpConnectedAppsCard";

const app = (over: Partial<McpConnectedApp> = {}): McpConnectedApp => ({
  id: "c1",
  clientId: "https://claude.example/oauth/client.json",
  clientName: "Claude",
  status: "pending",
  allowProposals: false,
  createdAt: "2026-12-21T09:05:00.000Z",
  lastUsedAt: null,
  ...over,
});

const renderCard = (props: Partial<McpConnectedAppsCardProps> = {}) => {
  const handlers = {
    onApprove: vi.fn(async () => undefined),
    onDisconnect: vi.fn(async () => undefined),
    onSetAllowProposals: vi.fn(async () => undefined),
  };
  render(<McpConnectedAppsCard apps={[app()]} {...handlers} {...props} />);
  return handlers;
};

describe("McpConnectedAppsCard", () => {
  it("shows each app's name, status, first connected day and last use, in London", () => {
    renderCard({
      apps: [
        app(),
        app({
          id: "c2",
          clientName: null,
          status: "approved",
          lastUsedAt: "2026-12-21T10:30:00.000Z",
        }),
      ],
    });
    const first = screen.getByTestId("connected-app-c1");
    expect(first.textContent).toContain("Claude");
    expect(first.textContent).toContain("Waiting for approval");
    // The London calendar day: 23:30 UTC on 30 June is already 1 July in London.
    expect(formatWhen("2026-12-21T09:05:00.000Z")).toBe("21 Dec 2026");
    expect(formatWhen("2026-06-30T23:30:00.000Z")).toBe("1 Jul 2026");
    expect(first.textContent).toContain("First connected 21 Dec 2026");
    expect(first.textContent).toContain("Not used yet");
    const second = screen.getByTestId("connected-app-c2");
    expect(second.textContent).toContain("Unnamed AI app");
    expect(second.textContent).toContain("Approved");
    expect(second.textContent).toContain("Last used 21 Dec 2026");
  });

  it("says when no apps are connected, and shows nothing while loading", () => {
    const { unmount } = render(
      <McpConnectedAppsCard
        apps={[]}
        onApprove={vi.fn()}
        onDisconnect={vi.fn()}
        onSetAllowProposals={vi.fn()}
      />,
    );
    expect(screen.getByTestId("connected-apps-empty").textContent).toBe("No apps connected yet.");
    unmount();
    render(
      <McpConnectedAppsCard
        apps={null}
        onApprove={vi.fn()}
        onDisconnect={vi.fn()}
        onSetAllowProposals={vi.fn()}
      />,
    );
    expect(screen.queryByTestId("connected-apps-empty")).toBeNull();
    expect(screen.queryByTestId("connected-apps-list")).toBeNull();
  });

  it("approves only after a confirm that names the app and what it can read", async () => {
    const { onApprove } = renderCard();
    fireEvent.click(screen.getByTestId("approve-app-c1"));
    expect(onApprove).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Approve Claude?")).toBeDefined();
    expect(dialog.textContent).toContain('read the data sets you share under "What AI can use"');
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(onApprove).toHaveBeenCalledWith("c1"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("keeps the approve dialog open with a safe message when approval fails", async () => {
    const { onApprove } = renderCard();
    onApprove.mockRejectedValueOnce(new Error(CONNECTED_APPS_COPY.needsData));
    fireEvent.click(screen.getByTestId("approve-app-c1"));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve" }));
    expect(await within(dialog).findByText(CONNECTED_APPS_COPY.needsData)).toBeDefined();
    // Any other error text is never shown.
    onApprove.mockRejectedValueOnce(new Error("internal detail"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve" }));
    expect(await within(dialog).findByText(CONNECTED_APPS_COPY.approveFailed)).toBeDefined();
    expect(dialog.textContent).not.toContain("internal detail");
  });

  it("disconnects only after a confirm", async () => {
    const { onDisconnect } = renderCard({ apps: [app({ status: "approved" })] });
    fireEvent.click(screen.getByTestId("disconnect-app-c1"));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Disconnect Claude?")).toBeDefined();
    expect(onDisconnect).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Disconnect" }));
    await waitFor(() => expect(onDisconnect).toHaveBeenCalledWith("c1"));
  });

  it("offers the proposals switch, off by default, only for an approved app", async () => {
    const { onSetAllowProposals } = renderCard({
      apps: [app(), app({ id: "c2", status: "approved" })],
    });
    expect(screen.queryByTestId("connected-app-proposals-c1")).toBeNull();
    const toggle = screen.getByRole<HTMLInputElement>("switch", {
      name: "Let this app propose changes for you to review",
    });
    expect(toggle.checked).toBe(false);
    fireEvent.click(toggle);
    await waitFor(() => expect(onSetAllowProposals).toHaveBeenCalledWith("c2", true));
  });

  it("shows a safe message when the switch cannot be saved", async () => {
    const { onSetAllowProposals } = renderCard({ apps: [app({ status: "approved" })] });
    onSetAllowProposals.mockRejectedValueOnce(new Error(CONNECTED_APPS_COPY.changedElsewhere));
    fireEvent.click(screen.getByRole("switch"));
    expect((await screen.findByRole("alert")).textContent).toBe(
      CONNECTED_APPS_COPY.changedElsewhere,
    );
  });

  it("has no actions for a disconnected app", () => {
    renderCard({ apps: [app({ status: "revoked" })] });
    expect(screen.getByTestId("connected-app-c1").textContent).toContain("Disconnected");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("holds back Approve while nothing is shared, pointing at What AI can use", () => {
    renderCard({ sharesData: false });
    expect(screen.getByTestId("approve-app-c1").hasAttribute("disabled")).toBe(true);
    const notice = screen.getByTestId("connected-apps-needs-data");
    expect(notice.querySelector("a")?.getAttribute("href")).toBe("#ai-data-access");
  });

  it("never mentions email or Slack", () => {
    renderCard({ apps: [app(), app({ id: "c2", status: "approved" })] });
    expect(document.body.textContent ?? "").not.toMatch(/e-?mail|slack/i);
    expect(JSON.stringify(CONNECTED_APPS_COPY)).not.toMatch(/e-?mail|slack/i);
  });
});
