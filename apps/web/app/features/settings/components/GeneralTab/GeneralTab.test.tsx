import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import { GeneralTab } from "./GeneralTab";

const mockUpdateProfile = vi.fn().mockResolvedValue(undefined);

vi.mock("~/hooks/useUserProfile", async () => {
  const actual: typeof import("~/hooks/useUserProfile") =
    await vi.importActual("~/hooks/useUserProfile");
  return {
    ...actual,
    useUserProfile: () => ({ profile: actual.DEFAULT_PROFILE, updateProfile: mockUpdateProfile }),
  };
});

describe("<GeneralTab />", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateProfile.mockResolvedValue(undefined);
  });

  it("holds Phone tabs, Quick actions, Sections you use, the net worth choices, the check-in day and Motion, in that order", () => {
    render(<GeneralTab profile={DEFAULT_PROFILE} />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Phone tabs",
      "Quick actions",
      "Sections you use",
      "What counts in your net worth",
      "Monthly check-in",
      "Motion",
    ]);
    // The anchors other pages link to stay as they were.
    expect(document.getElementById("net-worth")).not.toBeNull();
    expect(document.getElementById("settings-check-in")).not.toBeNull();
  });

  it("saves Self Assessment through the profile", async () => {
    render(<GeneralTab profile={{ ...DEFAULT_PROFILE, enabledPages: [], dashboardWidgets: [] }} />);
    fireEvent.click(screen.getByRole("switch", { name: "Self Assessment" }));
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith({
        // Nothing stored stands for the default pages, so switching Self Assessment on keeps
        // them on (it used to save ["tax"] alone, which turned every default page off).
        enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "tax"],
        dashboardWidgets: ["tax"],
      }),
    );
  });

  it("offers only the net worth choices that apply to the accounts, and all when unknown", () => {
    const { unmount } = render(
      <GeneralTab
        profile={DEFAULT_PROFILE}
        netWorthChoices={{ property: false, studentLoan: true, pension: false }}
      />,
    );
    expect(screen.queryByLabelText(/Count property you own/)).toBeNull();
    expect(screen.getByLabelText("Count your student loan as a debt")).toBeDefined();
    expect(screen.queryByLabelText("Count your pensions in what you own")).toBeNull();
    unmount();
    render(<GeneralTab profile={DEFAULT_PROFILE} netWorthChoices={null} />);
    expect(screen.getByLabelText(/Count property you own/)).toBeDefined();
    expect(screen.getByLabelText("Count your student loan as a debt")).toBeDefined();
    // No saved pension choice reads as off.
    const pension = screen.getByLabelText("Count your pensions in what you own");
    expect(pension).toHaveProperty("checked", false);
  });

  it("saves a phone tab through the profile", async () => {
    render(<GeneralTab profile={{ ...DEFAULT_PROFILE, phoneTabs: null }} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Fourth tab" }), {
      target: { value: "pension" },
    });
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith({
        phoneTabs: ["budget", "takeHome", "pension"],
      }),
    );
  });

  it("saves quick actions through the same profile save as the phone tabs", async () => {
    render(<GeneralTab profile={{ ...DEFAULT_PROFILE, quickActions: ["addDebt"] }} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Second action" }), {
      target: { value: "checkIn" },
    });
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith({ quickActions: ["addDebt", "checkIn"] }),
    );
  });
});
