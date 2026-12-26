import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { receiptReadingClient } from "~/features/tax/receiptReading";
import { WAITING_ACCESS } from "~/features/view-access/fixtures";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { CountryContext } from "~/hooks/useUkRules";
import { USER_STORAGE_KEYS } from "~/utils/userStorage";
import { DeleteAccountSection } from "../DeleteAccountSection/DeleteAccountSection";
import { DataTab } from "./DataTab";

const mockResetFinancialData = vi.fn().mockResolvedValue(undefined);

const fetcher = vi.hoisted(() => ({
  state: "idle" as "idle" | "submitting" | "loading",
  data: undefined as unknown,
  submit: (() => undefined) as (...args: Array<unknown>) => unknown,
}));
vi.mock("react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router")>()),
  useFetcher: () => fetcher,
  useRevalidator: () => ({ revalidate: vi.fn(), state: "idle" }),
}));

vi.mock("~/hooks/useUserProfile", async () => {
  const actual: typeof import("~/hooks/useUserProfile") =
    await vi.importActual("~/hooks/useUserProfile");
  return {
    ...actual,
    useUserProfile: () => ({
      profile: actual.DEFAULT_PROFILE,
      resetFinancialData: mockResetFinancialData,
    }),
  };
});

describe("<DataTab />", () => {
  beforeEach(() => {
    vi.spyOn(receiptReadingClient, "status").mockResolvedValue({ enabled: false, optedIn: false });
    vi.clearAllMocks();
    fetcher.state = "idle";
    fetcher.data = undefined;
    fetcher.submit = vi.fn();
  });

  it("offers a data download and account deletion alongside the data deletion", () => {
    render(<DataTab />);
    expect(screen.getByRole("heading", { name: "Download your data" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "Delete your account" })).toBeDefined();
  });

  it("says who can look at the person's finances when view-only access is on", async () => {
    render(
      <MemoryRouter>
        <RolloutFeaturesContext.Provider value={["viewAccess"]}>
          <DataTab viewAccess={{ items: [], taxYears: [] }} />
        </RolloutFeaturesContext.Provider>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("heading", { name: "View-only access" })).toBeDefined();
  });

  it("still says so while it is off, to somebody who has given access, after the last one goes", async () => {
    const given = { items: [WAITING_ACCESS], taxYears: [] };
    const { rerender } = render(<DataTab viewAccess={given} />);
    expect(await screen.findByRole("heading", { name: "View-only access" })).toBeDefined();
    fetcher.data = { ok: true, done: "stopped" };
    rerender(<DataTab viewAccess={{ items: [], taxYears: [] }} />);
    expect(screen.getByRole("heading", { name: "View-only access" })).toBeDefined();
  });

  it("still shows it while it is off when the read failed", async () => {
    const { rerender } = render(<DataTab viewAccess={null} />);
    expect(await screen.findByRole("button", { name: "Try again" })).toBeDefined();
    rerender(<DataTab viewAccess={{ items: [], taxYears: [] }} />);
    expect(screen.queryByRole("heading", { name: "View-only access" })).toBeNull();
  });

  it("holds no place for it while it is off and nobody was given access", () => {
    render(<DataTab viewAccess={{ items: [], taxYears: [] }} />);
    expect(screen.queryByTestId("settings-view-access-loading")).toBeNull();
    expect(screen.queryByRole("heading", { name: "View-only access" })).toBeNull();
  });

  it.each([
    [
      "the UK",
      "GB",
      "This deletes your accounts and balances, budget entries and tax records. You then set up Flump again.",
      "All income and cost records by tax year",
      "Your budget, savings and tax records",
    ],
    [
      "Ireland",
      "IE",
      "This deletes your accounts and balances, budget entries and other records. You then set up Flump again.",
      "All income and cost records",
      "Your budget, savings and other records",
    ],
  ])("says what each deletion takes, for %s", (_name, country, description, reset, account) => {
    render(
      <CountryContext.Provider value={country}>
        <DataTab />
      </CountryContext.Provider>,
    );
    expect(screen.getByText(description)).toBeDefined();
    fireEvent.click(screen.getByTestId("reset-financial-data-trigger"));
    expect(screen.getByText(reset)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByTestId("delete-account-trigger"));
    expect(screen.getByText(account)).toBeDefined();
  });

  it("posts the delete intent and the DELETE phrase to the settings route", () => {
    render(<DataTab />);
    fireEvent.click(screen.getByTestId("delete-account-trigger"));
    fireEvent.change(screen.getByLabelText(/to confirm/i), { target: { value: "DELETE" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    expect(fetcher.submit).toHaveBeenCalledWith(
      { intent: "delete-account", confirmation: "DELETE" },
      { method: "post", action: "/app/settings" },
    );
  });

  it("shows the identity_pending outcome from the action", () => {
    fetcher.data = { outcome: "identity_pending" };
    render(<DataTab />);
    fireEvent.click(screen.getByTestId("delete-account-trigger"));
    expect(screen.getByRole("alert").textContent).toContain("could not finish removing your login");
  });

  it("labels the section with Delete wording and subtle danger triggers (owner item 25)", () => {
    render(<DataTab />);
    expect(screen.getByRole("heading", { name: "Delete your financial data" })).toBeDefined();
    const trigger = screen.getByTestId("reset-financial-data-trigger");
    expect(trigger.textContent).toBe("Delete financial data");
    expect(trigger.getAttribute("data-variant")).toBe("dangerSubtle");
    expect(screen.getByTestId("delete-account-trigger").getAttribute("data-variant")).toBe(
      "dangerSubtle",
    );
  });

  it("does nothing until the reset is confirmed", () => {
    render(<DataTab />);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(mockResetFinancialData).not.toHaveBeenCalled();
  });

  it("requires typing RESET to confirm", async () => {
    render(<DataTab />);
    fireEvent.click(screen.getByTestId("reset-financial-data-trigger"));
    expect(screen.getByText("Delete all your financial data?", { selector: "h2" })).toBeDefined();

    const confirmBtn = screen.getByRole("button", {
      name: "Delete financial data",
    }) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/to confirm/i), { target: { value: "nope" } });
    expect(confirmBtn.disabled).toBe(true);
    fireEvent.click(confirmBtn);
    expect(mockResetFinancialData).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/to confirm/i), { target: { value: "reset" } });
    expect(confirmBtn.disabled).toBe(false);
    fireEvent.click(confirmBtn);
    await waitFor(() => expect(mockResetFinancialData).toHaveBeenCalledTimes(1));
  });

  it("resets once even when confirm is clicked twice quickly", async () => {
    let release: () => void = () => {};
    mockResetFinancialData.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    render(<DataTab />);
    fireEvent.click(screen.getByTestId("reset-financial-data-trigger"));
    fireEvent.change(screen.getByLabelText(/to confirm/i), { target: { value: "RESET" } });
    const confirmBtn = screen.getByRole("button", { name: "Delete financial data" });
    fireEvent.click(confirmBtn);
    fireEvent.click(confirmBtn);
    expect(mockResetFinancialData).toHaveBeenCalledTimes(1);
    release();
    await waitFor(() => expect(screen.getByText("All financial data deleted")).toBeDefined());
  });

  it("shows the fixed failure message, never the server's, and keeps the dialog open", async () => {
    mockResetFinancialData.mockRejectedValueOnce(new Error("Reset failed on the server"));
    render(<DataTab />);
    fireEvent.click(screen.getByTestId("reset-financial-data-trigger"));
    fireEvent.change(screen.getByLabelText(/to confirm/i), { target: { value: "RESET" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete financial data" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "We could not delete your financial data. Nothing has changed. Try again.",
    );
    expect(alert.textContent).not.toContain("Reset failed on the server");
    expect(screen.getByRole("alertdialog")).toBeDefined();
  });

  const fillUserStorage = () => {
    for (const key of USER_STORAGE_KEYS) {
      localStorage.setItem(key, "kept");
    }
  };
  const confirmReset = () => {
    fireEvent.click(screen.getByTestId("reset-financial-data-trigger"));
    fireEvent.change(screen.getByLabelText(/to confirm/i), { target: { value: "RESET" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete financial data" }));
  };

  it("clears this browser's stored user data after a successful reset (CS-3, AI-11)", async () => {
    fillUserStorage();
    render(<DataTab />);
    confirmReset();
    await waitFor(() => expect(screen.getByText("All financial data deleted")).toBeDefined());
    for (const key of USER_STORAGE_KEYS) {
      expect(localStorage.getItem(key)).toBeNull();
    }
  });

  it("leaves this browser's stored user data in place when the reset fails", async () => {
    fillUserStorage();
    mockResetFinancialData.mockRejectedValueOnce(new Error("Reset failed on the server"));
    render(<DataTab />);
    confirmReset();
    await screen.findByRole("alert");
    for (const key of USER_STORAGE_KEYS) {
      expect(localStorage.getItem(key)).toBe("kept");
    }
    localStorage.clear();
  });

  it("asks for a fresh sign-in when the reset needs a recent login", async () => {
    const { RecentLoginRequiredError } = await import("~/hooks/useUserProfile");
    mockResetFinancialData.mockRejectedValueOnce(new RecentLoginRequiredError());
    render(<DataTab />);
    fireEvent.click(screen.getByTestId("reset-financial-data-trigger"));
    fireEvent.change(screen.getByLabelText(/to confirm/i), { target: { value: "RESET" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete financial data" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "For your security, sign in again, then try again.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Sign in again" }));
    expect(fetcher.submit).toHaveBeenCalledWith(
      { next: "/app/settings?tab=data" },
      { method: "post", action: "/logout" },
    );
  });

  it("leads to the business when others use it", async () => {
    const { BusinessHasPeopleError } = await import("~/hooks/useUserProfile");
    mockResetFinancialData.mockRejectedValueOnce(new BusinessHasPeopleError());
    render(<DataTab />);
    fireEvent.click(screen.getByTestId("reset-financial-data-trigger"));
    fireEvent.change(screen.getByLabelText(/to confirm/i), { target: { value: "RESET" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete financial data" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Other people use your");
    expect(screen.getByRole("link", { name: "Go to the people in your business" })).toBeDefined();
  });

  it("cancelling does not reset anything", () => {
    render(<DataTab />);
    fireEvent.click(screen.getByTestId("reset-financial-data-trigger"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mockResetFinancialData).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("orders Download, Privacy, Delete financial data, Delete account in one column", () => {
    render(<DataTab />);
    const tab = screen.getByTestId("settings-data-tab");
    const sections = Array.from(tab.children).filter((el) => el.tagName === "SECTION");
    expect(sections.map((el) => el.id)).toEqual([
      "export-data-section",
      "settings-privacy-choices",
      "settings-reset-data",
      "delete-account-section",
    ]);
    // No CSS reordering: reading, focus and visual order must come from the DOM alone.
    for (const section of sections) {
      expect(section.className.split(" ").some((c) => c.startsWith("ord_"))).toBe(false);
    }
    expect(tab.className.split(" ")).toContain("flex-d_column");
  });

  it("draws every section with its tile and header, and one card (14.8)", () => {
    render(<DataTab />);
    for (const id of [
      "export-data-section",
      "settings-privacy-choices",
      "settings-reset-data",
      "delete-account-section",
    ]) {
      const section = document.getElementById(id);
      expect(section.className).not.toContain("bd-b-w_0");
      expect(section.className).not.toContain("d_none");
      expect(section.querySelectorAll("[data-card]")).toHaveLength(1);
      expect(section.querySelector<HTMLElement>("[data-card]").className).not.toContain(
        "w_fit-content",
      );
    }
  });

  it("keeps the hooks the terms screen's styles read (W3)", () => {
    render(<DataTab />);
    for (const id of ["export-data-section", "delete-account-section"]) {
      const section = document.getElementById(id);
      expect(section.querySelector(":scope > [id$='-header']")).not.toBeNull();
      expect(section.querySelector("[data-tile-tone]")).not.toBeNull();
      expect(section.querySelector("h2")).not.toBeNull();
      expect(section.querySelector("[data-card]")).not.toBeNull();
    }
  });
});
