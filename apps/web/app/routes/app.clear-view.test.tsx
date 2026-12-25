import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRoutesStub } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { isPlainShell } from "~/features/onboarding/focusedShell";
import ClearViewRoute, { handle, loader } from "./app.clear-view";

const { loadRootFeatures, loadWorkspacePicture, updateProfile } = vi.hoisted(() => ({
  loadRootFeatures: vi.fn(),
  loadWorkspacePicture: vi.fn(),
  updateProfile: vi.fn(),
}));
vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("~/services/backend-client.server", () => ({ loadWorkspacePicture }));
vi.mock("~/services/root-features.server", () => ({ loadRootFeatures }));
vi.mock("~/hooks/useRolloutFeatures", () => ({ useRolloutFeatures: () => ["checkIn"] }));
vi.mock("~/hooks/useUserProfile", () => ({
  useSavedProfile: () => null,
  useUserProfile: () => ({ profile: {}, updateProfile }),
}));

function HomeStub() {
  return <p>Home</p>;
}

const SAVINGS = { id: "a", name: "Savings", type: "Saving", balance: 5000 };
/** Starts the page with one savings account saved and the last check-in given. */
const start = (latestCheckInMonth: string, accounts = [SAVINGS]) => {
  loadWorkspacePicture.mockResolvedValue({
    accessToken: "token",
    accounts,
    closedAccounts: [],
    accountDetails: [],
    userProfile: { checkInDay: 1 },
    budgetEntries: [],
    taxRecords: [],
    latestCheckInMonth,
    latestStartedCheckInMonth: latestCheckInMonth,
  });
  const Stub = createRoutesStub([
    { path: "/app/clear-view", Component: ClearViewRoute, loader },
    { path: "/", Component: HomeStub },
  ]);
  render(<Stub initialEntries={["/app/clear-view"]} />);
};
const open = async (...saved: Parameters<typeof start>) => {
  start(...saved);
  return screen.findByRole("button", { name: "Switch to Full view" });
};

describe("/app/clear-view", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-25T12:00:00Z"), toFake: ["Date"] });
    updateProfile.mockReset();
    loadRootFeatures.mockResolvedValue(["clearView"]);
  });
  afterEach(() => vi.useRealTimers());

  it("asks for a plain page", () => {
    expect(isPlainShell([{ handle }])).toBe(true);
    expect(isPlainShell([{ handle: undefined }])).toBe(false);
  });

  it("dates the figures and offers the check-in that is due", async () => {
    await open("2026-11");
    expect(screen.getByText("Your figures on 25 Dec 2026")).toBeTruthy();
    // Net worth, the account and its total, and the savings total.
    expect(screen.getAllByText("£5,000")).toHaveLength(4);
    expect(screen.getByRole("link", { name: "Start monthly check-in" })).toBeTruthy();
  });

  it("offers no check-in with no account to check in", async () => {
    await open("2026-11", []);
    expect(screen.queryByRole("link", { name: /check-in/ })).toBeNull();
  });

  it.each([[[]], [null]])("goes to Home when the open areas are %j", async (features) => {
    loadRootFeatures.mockResolvedValue(features);
    start("2026-12");
    expect(await screen.findByText("Home")).toBeTruthy();
  });

  it("offers no check-in once this month's is done", async () => {
    await open("2026-12");
    expect(screen.queryByRole("link", { name: /check-in/ })).toBeNull();
  });

  it("saves Full view, then opens Home", async () => {
    updateProfile.mockResolvedValue(undefined);
    await userEvent.click(await open("2026-12"));
    await screen.findByText("Home");
    expect(updateProfile).toHaveBeenCalledWith({ clearView: false }, { reload: false });
  });

  it("stays, and says so, when the switch cannot be saved", async () => {
    updateProfile.mockRejectedValue(new Error("offline"));
    await userEvent.click(await open("2026-12"));
    await waitFor(() => expect(screen.getByText(/We could not switch the view/)).toBeTruthy());
    expect(screen.queryByText("Home")).toBeNull();
  });
});
