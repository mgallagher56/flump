import { expectPageRules } from "@repo/ui/testing";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { createMemoryRouter, MemoryRouter, RouterProvider, useNavigate } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { parseSettingsTab, settingsRedirectForProfileUrl } from "~/features/settings/settings-tabs";
import { receiptReadingClient } from "~/features/tax/receiptReading";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import { SettingsPage } from "./SettingsPage";

const mockUpdateProfile = vi.fn().mockResolvedValue(undefined);

vi.mock("~/features/ai-connections/useMcpTokens", () => ({
  useMcpTokens: () => ({ tokens: [], create: vi.fn(), revoke: vi.fn(), contextPack: vi.fn() }),
}));

vi.mock("~/hooks/useUserProfile", async () => {
  const actual: typeof import("~/hooks/useUserProfile") =
    await vi.importActual("~/hooks/useUserProfile");
  return {
    ...actual,
    useUserProfile: () => ({
      profile: actual.DEFAULT_PROFILE,
      setProfile: vi.fn(),
      updateProfile: mockUpdateProfile,
      sendPasswordResetEmail: vi.fn(),
      resetFinancialData: vi.fn().mockResolvedValue(undefined),
    }),
  };
});

const GoToSecurity = () => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate("/app/settings?tab=security")}>
      go
    </button>
  );
};

/** Opens a tab, then lets the panels finish their own updates (each re-checks its tab stop). */
const pressTab = async (name: string) => {
  const tab = screen.getByRole("tab", { name });
  await act(async () => {
    fireEvent.pointerDown(tab, { button: 0 });
    fireEvent.keyDown(tab, { key: "Enter", code: "Enter" });
  });
};

const profile = { ...DEFAULT_PROFILE, firstName: "Jane", lastName: "Doe" };

const renderInRouter = () => {
  const router = createMemoryRouter(
    [
      {
        path: "/app/settings",
        element: <SettingsPage initialProfile={profile} user={{ email: "j@example.com" }} />,
      },
      { path: "/app/profile", element: <p>Profile page</p> },
    ],
    { initialEntries: ["/app/settings"] },
  );
  render(<RouterProvider router={router} />);
  return router;
};

describe("<SettingsPage />", () => {
  beforeEach(() => {
    vi.spyOn(receiptReadingClient, "status").mockResolvedValue({ enabled: false, optedIn: false });
    vi.clearAllMocks();
    window.history.pushState({}, "", "/");
  });

  it("has one h1 'Settings', no hero and no save button: every setting saves on change", () => {
    const { container } = render(
      <SettingsPage initialProfile={profile} user={{ email: "j@example.com" }} />,
    );
    const h1s = screen.getAllByRole("heading", { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]?.textContent).toBe("Settings");
    expect(container.querySelector('[data-tone="hero"]')).toBeNull();
    expect(screen.queryByTestId("settings-hero")).toBeNull();
    expectPageRules(container);
    expect(container.querySelectorAll('button[data-variant="primary"]')).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
  });

  it.each([
    ["offers the colours where Plus can be shown", null, 1],
    ["leaves them out when the phone app opens Settings", undefined, 0],
  ])("%s", (_what, plan, shown) => {
    render(
      <RolloutFeaturesContext.Provider value={["appColours", "plus"]}>
        <SettingsPage initialProfile={profile} plan={plan} user={{ email: "j@example.com" }} />
      </RolloutFeaturesContext.Provider>,
    );
    expect(screen.queryAllByRole("radio", { name: "Violet" })).toHaveLength(shown);
  });

  it("shows the email once, on the Security tab", async () => {
    render(<SettingsPage initialProfile={profile} user={{ email: "j@example.com" }} />);
    expect(screen.queryAllByText("j@example.com")).toHaveLength(0);
    await pressTab("Security");
    expect(screen.getAllByText("j@example.com")).toHaveLength(1);
  });

  it("prefers accountEmail, then user.email, then profile.email, then the fallback", () => {
    const accountEmail = ["account", "example.com"].join("@");
    const sessionEmail = ["session", "example.com"].join("@");
    const profileEmail = ["profile", "example.com"].join("@");
    const withProfileEmail = { ...profile, email: profileEmail };

    const { unmount } = render(
      <SettingsPage
        accountEmail={accountEmail}
        initialProfile={withProfileEmail}
        initialTab="security"
        user={{ email: sessionEmail }}
      />,
    );
    expect(screen.getByTestId("user-email-display").textContent).toBe(accountEmail);
    unmount();

    const { unmount: unmountSession } = render(
      <SettingsPage
        accountEmail={null}
        initialProfile={withProfileEmail}
        initialTab="security"
        user={{ email: sessionEmail }}
      />,
    );
    expect(screen.getByTestId("user-email-display").textContent).toBe(sessionEmail);
    unmountSession();

    const { unmount: unmountProfile } = render(
      <SettingsPage
        accountEmail={null}
        initialProfile={withProfileEmail}
        initialTab="security"
        user={{}}
      />,
    );
    expect(screen.getByTestId("user-email-display").textContent).toBe(profileEmail);
    unmountProfile();

    render(
      <SettingsPage
        accountEmail={null}
        initialProfile={{ ...profile, email: null }}
        initialTab="security"
        user={{}}
      />,
    );
    expect(screen.getByTestId("user-email-display").textContent).toBe(
      "Your email cannot be shown here right now.",
    );
  });

  it("renders no bare native <select>: every select is the @repo/ui Select", async () => {
    const { container } = render(<SettingsPage initialProfile={profile} />);
    for (const tab of ["General", "What you use", "Security", "Connect AI", "Data"]) {
      await pressTab(tab);
      for (const select of Array.from(container.querySelectorAll("select"))) {
        // The @repo/ui Select wraps its control with a chevron icon; a bare <select> has none.
        expect(select.parentElement?.querySelector("svg")).not.toBeNull();
        expect(select.className).not.toBe("");
      }
    }
  });

  it("offers General, What you use, Security, Connect AI and Data tabs, starting on General", () => {
    render(<SettingsPage initialProfile={profile} />);
    const names = within(screen.getByRole("tablist", { name: "Settings sections" }))
      .getAllByRole("tab")
      .map((t) => t.textContent);
    expect(names).toEqual(["General", "What you use", "Security", "Connect AI", "Data"]);
    expect(screen.getByRole("tab", { name: "General" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("settings-general-tab")).toBeDefined();
    // Facts about you are on the Profile page, not here.
    expect(screen.queryByTestId("first-name-input")).toBeNull();
  });

  it("switches to the Security, Connect AI and Data tabs", async () => {
    render(<SettingsPage initialProfile={profile} />);
    await pressTab("Security");
    expect(screen.getByTestId("settings-security-tab")).toBeDefined();
    expect(screen.queryByTestId("offline-context-pack-card")).toBeNull();
    await pressTab("Connect AI");
    expect(screen.getByTestId("settings-connect-ai-tab")).toBeDefined();
    expect(screen.getByTestId("offline-context-pack-card")).toBeDefined();
    await pressTab("Data");
    expect(screen.getByTestId("reset-financial-data-trigger")).toBeDefined();
  });

  it("counts opening the Connect AI tab, and not the other tabs", async () => {
    const track = vi.fn();
    Object.assign(window, { umami: { track } });
    try {
      render(<SettingsPage initialProfile={profile} />);
      await pressTab("Security");
      expect(track).not.toHaveBeenCalled();
      await pressTab("Connect AI");
      expect(track.mock.calls).toEqual([["connect-ai-open"]]);
    } finally {
      Reflect.deleteProperty(window, "umami");
    }
  });

  it("has no Household tab without household data, and ?tab=household falls back like an unknown tab", () => {
    window.history.pushState({}, "", "/app/settings?tab=household");
    render(<SettingsPage household={null} initialProfile={profile} />);
    expect(screen.queryByRole("tab", { name: "Household" })).toBeNull();
    expect(screen.queryByTestId("settings-household-tab")).toBeNull();
    expect(screen.getByRole("tab", { name: "General" }).getAttribute("aria-selected")).toBe("true");
  });

  it("adds a Household tab when the loader had household data, and ?tab=household opens it", async () => {
    const router = createMemoryRouter(
      [
        {
          path: "/app/settings",
          element: (
            <SettingsPage
              household={{
                state: { household: null, invitation: null },
                shareableAccounts: null,
                shareableBudgetLines: null,
              }}
              initialProfile={profile}
            />
          ),
        },
      ],
      { initialEntries: ["/app/settings?tab=household"] },
    );
    render(<RouterProvider router={router} />);
    const names = within(screen.getByRole("tablist", { name: "Settings sections" }))
      .getAllByRole("tab")
      .map((t) => t.textContent);
    expect(names).toEqual([
      "General",
      "What you use",
      "Security",
      "Connect AI",
      "Data",
      "Household",
    ]);
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Household" }).getAttribute("aria-selected")).toBe(
        "true",
      ),
    );
    expect(screen.getByTestId("settings-household-tab")).toBeDefined();
  });

  it("renders the starting tab the loader chose in the first HTML: who the household is with and how to leave", () => {
    const router = createMemoryRouter(
      [
        {
          path: "/app/settings",
          element: (
            <SettingsPage
              household={{
                state: {
                  household: {
                    sharesJointSummary: false,
                    withName: "Sam",
                    sharesRetirementEstimate: false,
                    sharesIncomeComparison: false,
                    currenciesDiffer: false,
                    sharedAccountIds: null,
                    pastBalancesAccountIds: [],
                  },
                  invitation: null,
                },
                shareableAccounts: [],
                shareableBudgetLines: [],
              }}
              initialProfile={profile}
              initialTab="household"
            />
          ),
        },
      ],
      { initialEntries: ["/app/settings?tab=household"] },
    );
    // Server rendering runs no effects, so this is what the first HTML shows.
    const html = renderToString(<RouterProvider router={router} />);
    const page = document.createElement("div");
    page.innerHTML = html;
    const selected = page.querySelector('[role="tab"][aria-selected="true"]');
    expect(selected?.textContent).toBe("Household");
    expect(page.textContent).toContain("You share a household with Sam.");
    expect(within(page).getByRole("button", { name: "Leave household" })).toBeDefined();
  });

  it("has a Plan tab only while there is a plan to show (14.3)", async () => {
    const { unmount } = render(<SettingsPage initialProfile={profile} />);
    expect(screen.queryByRole("tab", { name: "Plan" })).toBeNull();
    unmount();
    // Null: the plus area is on and the plan could not be read; the tab says so.
    const router = createMemoryRouter(
      [
        {
          path: "/app/settings",
          element: <SettingsPage initialProfile={profile} plan={null} />,
        },
      ],
      { initialEntries: ["/app/settings?tab=plan"] },
    );
    render(<RouterProvider router={router} />);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "General",
      "What you use",
      "Security",
      "Plan",
      "Connect AI",
      "Data",
    ]);
    expect(screen.getByRole("tab", { name: "Plan" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("settings-plan-tab")).toBeDefined();
  });

  it("knows ?tab=plan only while the plan tab is there", () => {
    expect(parseSettingsTab("?tab=plan")).toBeNull();
    expect(parseSettingsTab("?tab=plan", { planAvailable: false })).toBeNull();
    expect(parseSettingsTab("?tab=plan", { planAvailable: true })).toBe("plan");
  });

  it("knows ?tab=household only when the tab is available", () => {
    expect(parseSettingsTab("?tab=household")).toBeNull();
    expect(parseSettingsTab("?tab=household", { householdAvailable: false })).toBeNull();
    expect(parseSettingsTab("?tab=household", { householdAvailable: true })).toBe("household");
  });

  it("parses the ?tab= deep link, including the old names", () => {
    expect(parseSettingsTab("?tab=general")).toBe("general");
    expect(parseSettingsTab("?tab=security")).toBe("security");
    expect(parseSettingsTab("?tab=profile_security")).toBe("security");
    expect(parseSettingsTab("?tab=connect-ai")).toBe("connect-ai");
    expect(parseSettingsTab("?tab=ai_connections")).toBe("connect-ai");
    expect(parseSettingsTab("?tab=data")).toBe("data");
    // Profile is its own page now, not a tab here.
    expect(parseSettingsTab("?tab=profile")).toBeNull();
    expect(parseSettingsTab("?tab=nope")).toBeNull();
    expect(parseSettingsTab("?tab=toString")).toBeNull();
    expect(parseSettingsTab("")).toBeNull();
  });

  it.each([
    ["?tab=security", "/app/settings?tab=security"],
    ["?tab=data", "/app/settings?tab=data"],
    ["?tab=household", "/app/settings?tab=household"],
    ["?tab=ai_connections", "/app/settings?tab=connect-ai"],
    ["?tab=profile_security", "/app/settings?tab=security"],
    ["?tab=connect-ai&from=email", "/app/settings?tab=connect-ai&from=email"],
    ["?utm_source=x&tab=data", "/app/settings?utm_source=x&tab=data"],
    ["", null],
    ["?tab=profile", null],
    ["?tab=nope", null],
  ])("sends the old Profile link %s to %s", (search, target) => {
    expect(settingsRedirectForProfileUrl(new URL(`https://app.example/app/profile${search}`))).toBe(
      target,
    );
  });

  it("opens the Connect AI tab for the old ?tab=ai_connections", () => {
    window.history.pushState({}, "", "/app/settings?tab=ai_connections");
    render(<SettingsPage initialProfile={profile} />);
    expect(screen.getByRole("tab", { name: "Connect AI" }).getAttribute("aria-selected")).toBe(
      "true",
    );
  });

  it("follows a changed search string while on the page", async () => {
    render(
      <MemoryRouter initialEntries={["/app/settings"]}>
        <GoToSecurity />
        <SettingsPage initialProfile={profile} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("tab", { name: "Security" }).getAttribute("aria-selected")).toBe(
      "false",
    );
    // The panels re-check their tab stop once the new one is in: let them finish.
    await act(async () => {
      fireEvent.click(screen.getByText("go"));
    });
    expect(screen.getByRole("tab", { name: "Security" }).getAttribute("aria-selected")).toBe(
      "true",
    );
  });

  it("uses manual activation: arrow keys move focus without changing tab", () => {
    render(<SettingsPage initialProfile={profile} />);
    const generalTab = screen.getByRole("tab", { name: "General" });
    act(() => generalTab.focus());
    fireEvent.keyDown(generalTab, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "General" }).getAttribute("aria-selected")).toBe("true");
  });

  it("shows the Motion setting on the General tab only, its sections 48px apart", async () => {
    render(<SettingsPage initialProfile={profile} user={{ email: "j@example.com" }} />);
    expect(screen.getByTestId("settings-motion")).toBeDefined();
    expect(screen.getByTestId("settings-general-tab").className.split(" ")).toContain("gap_12");
    for (const tab of ["Security", "Connect AI", "Data"]) {
      await pressTab(tab);
      expect(screen.queryByTestId("settings-motion")).toBeNull();
    }
  });
});
