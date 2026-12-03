import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { USER_STORAGE_KEYS } from "~/utils/userStorage";
import { DeleteAccountSection } from "../DeleteAccountSection";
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

  it("posts the delete intent and the DELETE phrase to the settings route", () => {
    render(<DataTab />);
    fireEvent.click(screen.getByTestId("delete-account-trigger"));
    fireEvent.change(screen.getByLabelText(/to confirm/i), { target: { value: "DELETE" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    expect(fetcher.submit).toHaveBeenCalledWith(
      { intent: "delete-account", confirmation: "DELETE" },
      { method: "post", action: "/app/profile" },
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
    expect(trigger.textContent).toBe("Delete all data");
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
      name: "Delete all data",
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
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    render(<DataTab />);
    fireEvent.click(screen.getByTestId("reset-financial-data-trigger"));
    fireEvent.change(screen.getByLabelText(/to confirm/i), { target: { value: "RESET" } });
    const confirmBtn = screen.getByRole("button", { name: "Delete all data" });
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
    fireEvent.click(screen.getByRole("button", { name: "Delete all data" }));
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
    fireEvent.click(screen.getByRole("button", { name: "Delete all data" }));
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
    fireEvent.click(screen.getByRole("button", { name: "Delete all data" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "For your security, sign in again, then try again.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Sign in again" }));
    expect(fetcher.submit).toHaveBeenCalledWith(
      { next: "/app/profile?tab=data" },
      { method: "post", action: "/logout" },
    );
  });

  it("cancelling does not reset anything", () => {
    render(<DataTab />);
    fireEvent.click(screen.getByTestId("reset-financial-data-trigger"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mockResetFinancialData).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("orders Download, Delete financial data, Delete account, then Privacy without CSS order tricks and keeps the D3 2x2 grid", () => {
    render(<DataTab />);
    const tab = screen.getByTestId("settings-data-tab");
    const sections = Array.from(tab.children).filter((el) => el.tagName === "SECTION");
    expect(sections.map((el) => el.id)).toEqual([
      "export-data-section",
      "settings-reset-data",
      "delete-account-section",
      "settings-privacy-choices",
    ]);
    for (const section of sections) {
      expect(section.className.split(" ").some((c) => c.startsWith("ord_"))).toBe(false);
    }
    expect(tab.className).toContain("grid-tc_repeat(2,_minmax(0,_1fr))");
    expect(tab.className).toContain('grid-template-areas_"export_privacy"_"reset_delete"');
    expect(tab.className).toContain("bd-t-c_border.strong");
    // The destructive pair sits apart below a strong divider at every width (D3), so neither
    // delete action sits beside the download button.
    const classes = tab.className.split(" ");
    expect(classes.filter((c) => c.endsWith("bd-t-c_border.strong")).length).toBe(1);
    expect(
      classes.some(
        (c) => c.includes("settings-reset-data") && c.includes("delete-account-section"),
      ),
    ).toBe(true);
    expect(classes.some((c) => c.endsWith("ai_start"))).toBe(true);
    // The tab places its own sections only: it no longer reaches into their tiles or cards.
    expect(classes.some((c) => c.includes("[data-card]") || c.includes("[data-tile-tone]"))).toBe(
      false,
    );
  });

  it("draws every section compact through its own prop, the download and delete cards sized to their buttons", () => {
    render(<DataTab />);
    const ids = [
      "export-data-section",
      "settings-privacy-choices",
      "settings-reset-data",
      "delete-account-section",
    ];
    for (const id of ids) {
      const section = document.getElementById(id) as HTMLElement;
      const classes = section.className.split(" ");
      // No header rule and no tile, a smaller heading (prototype r4 section 10).
      expect(classes.some((c) => c.includes("-header") && c.endsWith("bd-b-w_0"))).toBe(true);
      expect(classes.some((c) => c.includes("[data-tile-tone]") && c.endsWith("d_none"))).toBe(
        true,
      );
      expect(
        classes.some((c) => c.includes("-header") && c.includes("h2") && c.endsWith("fs_md")),
      ).toBe(true);
      const card = section.querySelector("[data-card]") as HTMLElement;
      expect(card.className).toContain("py_3.5");
      expect(card.className).toContain("px_4");
      expect(card.className.includes("w_fit-content")).toBe(id !== "settings-privacy-choices");
    }
  });

  it("leaves the sections as they are elsewhere: compact is off unless asked for", () => {
    render(<DeleteAccountSection onConfirm={vi.fn()} status="idle" />);
    const section = document.getElementById("delete-account-section") as HTMLElement;
    expect(section.className).not.toContain("bd-b-w_0");
    expect((section.querySelector("[data-card]") as HTMLElement).className).not.toContain("py_3.5");
  });

  it("keeps the hooks the terms screen's styles read (W3)", () => {
    render(<DataTab />);
    for (const id of ["export-data-section", "delete-account-section"]) {
      const section = document.getElementById(id) as HTMLElement;
      expect(section.querySelector(":scope > [id$='-header']")).not.toBeNull();
      expect(section.querySelector("[data-tile-tone]")).not.toBeNull();
      expect(section.querySelector("h2")).not.toBeNull();
      expect(section.querySelector("[data-card]")).not.toBeNull();
    }
  });
});
