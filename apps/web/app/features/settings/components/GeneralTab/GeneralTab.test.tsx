import { NEWS_EMAIL_CONSENT } from "@flump/api-contract";
import { NEWS_EMAILS } from "@flump/copy/settings";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import { GeneralTab } from "./GeneralTab";
import type { GeneralTabProps } from "./GeneralTab";

// The reminder switch submits through a router fetcher; the global setup stubs parts of react-router.
vi.mock("react-router", async () => await vi.importActual("react-router"));

function ReminderAvailableTab() {
  return (
    <GeneralTab profile={DEFAULT_PROFILE} checkInReminders={{ available: true, optedIn: false }} />
  );
}

/** What the next NewsTab is given. */
let news: GeneralTabProps["newsEmails"] = null;

function NewsTab() {
  return <GeneralTab profile={DEFAULT_PROFILE} newsEmails={news} />;
}

function AdminTab() {
  return <GeneralTab profile={DEFAULT_PROFILE} isBetaAdmin />;
}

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

  it("holds the net worth choices, the check-in day and Motion, then the two for phones, in that order", () => {
    render(<GeneralTab profile={DEFAULT_PROFILE} />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "What counts in your net worth",
      "Monthly check-in",
      "Motion",
      "Phone tabs",
      "Quick actions",
    ]);
    // The anchors other pages link to stay as they were.
    expect(document.getElementById("net-worth")).not.toBeNull();
    expect(document.getElementById("settings-check-in")).not.toBeNull();
  });

  it("ends with the admin's own sections for a beta admin alone", async () => {
    const Stub = createRoutesStub([{ path: "/", Component: AdminTab }]);
    const { unmount } = render(<Stub initialEntries={["/"]} />);
    await screen.findByRole("heading", { name: "Feedback and rollout" });
    expect(screen.getAllByRole("heading", { level: 2 }).at(-1)?.textContent).toBe(
      "Legal change emails",
    );
    unmount();
    render(<GeneralTab profile={DEFAULT_PROFILE} />);
    expect(screen.queryByRole("heading", { name: "Feedback and rollout" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Legal change emails" })).toBeNull();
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

  it("shows no reminder switch while the server cannot send, or when its state is unknown", () => {
    const { unmount } = render(
      <GeneralTab
        profile={DEFAULT_PROFILE}
        checkInReminders={{ available: false, optedIn: true }}
      />,
    );
    expect(screen.queryByRole("switch", { name: "Email me a reminder" })).toBeNull();
    unmount();
    render(<GeneralTab profile={DEFAULT_PROFILE} checkInReminders={null} />);
    expect(screen.queryByRole("switch", { name: "Email me a reminder" })).toBeNull();
  });

  it("shows the reminder switch in the check-in card when available, saving through the settings action", async () => {
    const submitted: Array<Record<string, FormDataEntryValue>> = [];
    let saves = true;
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: ReminderAvailableTab,
        action: async ({ request }) => {
          submitted.push(Object.fromEntries(await request.formData()));
          return { intent: "check-in-reminders", ok: saves };
        },
      },
    ]);
    render(<Stub initialEntries={["/"]} />);
    const toggle = await screen.findByRole("switch", { name: "Email me a reminder" });
    const isChecked = () => toggle instanceof HTMLInputElement && toggle.checked;
    expect(document.getElementById("settings-check-in")?.contains(toggle)).toBe(true);
    expect(isChecked()).toBe(false);

    saves = false;
    fireEvent.click(toggle);
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(submitted).toEqual([{ intent: "check-in-reminders", optedIn: "true" }]);
    // Not saved: the switch shows the saved state again.
    expect(isChecked()).toBe(false);
  });
});

const newsSwitch = () =>
  screen.queryByRole<HTMLInputElement>("switch", { name: NEWS_EMAIL_CONSENT.label });

describe("<GeneralTab /> news by email", () => {
  it.each([
    [{ available: false, subscribed: false }, false],
    [null, false],
    [{ available: true, subscribed: false }, true],
    // The list has closed, but someone on it can still leave.
    [{ available: false, subscribed: true }, true],
  ])("%o: shows the switch %s", async (newsEmails, shows) => {
    news = newsEmails;
    const Stub = createRoutesStub([{ path: "/", Component: NewsTab }]);
    render(<Stub initialEntries={["/"]} />);
    await screen.findByTestId("settings-general-tab");
    expect(newsSwitch() !== null).toBe(shows);
  });

  it("saves through the settings action and says why it could not", async () => {
    news = { available: true, subscribed: false };
    const submitted: Array<Record<string, FormDataEntryValue>> = [];
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: NewsTab,
        action: async ({ request }) => {
          submitted.push(Object.fromEntries(await request.formData()));
          return { intent: "news-emails", ok: false, reason: "unverified" };
        },
      },
    ]);
    render(<Stub initialEntries={["/"]} />);
    fireEvent.click(await screen.findByRole("switch", { name: NEWS_EMAIL_CONSENT.label }));
    expect((await screen.findByRole("alert")).textContent).toBe(NEWS_EMAILS.unverified);
    expect(submitted).toEqual([
      { intent: "news-emails", subscribed: "true", consentVersion: NEWS_EMAIL_CONSENT.version },
    ]);
    expect(newsSwitch()?.checked).toBe(false);
  });
});
