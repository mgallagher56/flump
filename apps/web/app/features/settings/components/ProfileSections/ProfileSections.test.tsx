import { ToastProvider } from "@repo/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import * as avatarUtils from "~/utils/avatar";
import { PROFILE_SAVE_FAILED, PROFILE_SAVED_MESSAGE, ProfileSections } from "./ProfileSections";

const mockUpdateProfile = vi.fn().mockResolvedValue(undefined);

vi.mock("~/hooks/useUserProfile", async () => {
  const actual: typeof import("~/hooks/useUserProfile") =
    await vi.importActual("~/hooks/useUserProfile");
  return {
    ...actual,
    useUserProfile: () => ({ profile: actual.DEFAULT_PROFILE, updateProfile: mockUpdateProfile }),
  };
});

describe("<ProfileSections />", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateProfile.mockResolvedValue(undefined);
  });

  it("renders initials as the thumbnail when there is no avatar", () => {
    render(
      <ProfileSections profile={{ ...DEFAULT_PROFILE, firstName: "Jane", lastName: "Doe" }} />,
    );
    expect(screen.getByTestId("user-avatar-fallback").textContent).toBe("JD");
    expect(screen.queryByTestId("remove-picture-button")).toBeNull();
  });

  it("shows the email the person signs in with, as text and not a field", () => {
    const email = ["jane", "example.com"].join("@");
    render(<ProfileSections email={email} profile={DEFAULT_PROFILE} />);
    expect(screen.getByText("Account email").nextElementSibling?.textContent).toBe(email);
    expect(screen.queryByRole("textbox", { name: /email/i })).toBeNull();
  });

  it("opens the form that changes it", () => {
    render(<ProfileSections profile={DEFAULT_PROFILE} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Change email" }));
    expect(screen.getByRole("dialog", { name: "Change your email" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("puts the headings side by side on shared rows, so their rules and cards start level", () => {
    render(<ProfileSections profile={DEFAULT_PROFILE} />);
    expect(screen.getByTestId("profile-sections").className).toContain(
      "[&_>_section]:lg:grid-tr_subgrid",
    );
  });

  it("says so when the email could not be read", () => {
    render(<ProfileSections email={null} profile={DEFAULT_PROFILE} />);
    expect(screen.getByTestId("profile-email").textContent).toBe(
      "Your email cannot be shown here right now.",
    );
  });

  it("shows the picture and a remove button when avatarUrl is set", () => {
    render(
      <ProfileSections profile={{ ...DEFAULT_PROFILE, avatarUrl: "https://example.com/p.jpg" }} />,
    );
    expect(screen.getByTestId("user-avatar-image")).toBeDefined();
    expect(screen.getByTestId("remove-picture-button")).toBeDefined();
  });

  it("uploads an image straight away", async () => {
    vi.spyOn(avatarUtils, "processImageFile").mockResolvedValueOnce("data:image/jpeg;base64,abc");
    render(<ProfileSections profile={DEFAULT_PROFILE} />);
    const file = new File(["x"], "avatar.png", { type: "image/png" });
    fireEvent.change(screen.getByTestId("profile-picture-input"), { target: { files: [file] } });
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith(
        expect.objectContaining({ avatarUrl: "data:image/jpeg;base64,abc" }),
      ),
    );
  });

  it("removes the image straight away", async () => {
    render(
      <ProfileSections profile={{ ...DEFAULT_PROFILE, avatarUrl: "data:image/jpeg;base64,e" }} />,
    );
    fireEvent.click(screen.getByTestId("remove-picture-button"));
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith(expect.objectContaining({ avatarUrl: null })),
    );
  });

  it("puts the saved picture back when the upload fails to save", async () => {
    vi.spyOn(avatarUtils, "processImageFile").mockResolvedValueOnce("data:image/jpeg;base64,new");
    mockUpdateProfile.mockRejectedValueOnce(new Error("boom"));
    render(<ProfileSections profile={DEFAULT_PROFILE} />);
    const file = new File(["x"], "avatar.png", { type: "image/png" });
    fireEvent.change(screen.getByTestId("profile-picture-input"), { target: { files: [file] } });
    await screen.findByText("We could not save your picture. Try again.");
    expect(screen.queryByTestId("user-avatar-image")).toBeNull();
    expect(screen.getByTestId("user-avatar-fallback")).toBeDefined();
  });

  it("keeps showing the picture when removing it fails to save", async () => {
    mockUpdateProfile.mockRejectedValueOnce(new Error("boom"));
    render(
      <ProfileSections profile={{ ...DEFAULT_PROFILE, avatarUrl: "data:image/jpeg;base64,e" }} />,
    );
    fireEvent.click(screen.getByTestId("remove-picture-button"));
    await screen.findByText(/We could not delete your profile picture/);
    expect(screen.getByTestId("user-avatar-image")).toBeDefined();
    expect(screen.getByTestId("remove-picture-button")).toBeDefined();
  });

  it("has no display name field, no country or currency, and no link back to profile", () => {
    render(<ProfileSections profile={DEFAULT_PROFILE} />);
    expect(screen.queryByLabelText(/display name/i)).toBeNull();
    expect(screen.queryByLabelText(/Country/i)).toBeNull();
    expect(screen.queryByLabelText(/Currency/i)).toBeNull();
    expect(screen.queryByRole("link", { name: /profile/i })).toBeNull();
  });

  it("points to the tax, pension and mortgage pages with text links, not buttons", () => {
    render(<ProfileSections profile={{ ...DEFAULT_PROFILE, housingStatus: "mortgage" }} />);
    const links = [
      ["Tax and take-home pay", "/app/take-home"],
      // Once, in the age and pay section.
      ["Your pension", "/app/pension"],
      ["Your mortgage", "/app/mortgage"],
    ] as const;
    for (const [name, href] of links) {
      const link = screen.getByRole("link", { name });
      expect(link.getAttribute("href")).toBe(href);
      expect(link.getAttribute("data-variant")).toBe("link");
    }
    expect(screen.queryByRole("button", { name: /go to/i })).toBeNull();
  });

  it("renders the selects with the @repo/ui Select, never a bare native select", () => {
    const { container } = render(<ProfileSections profile={DEFAULT_PROFILE} />);
    const selects = Array.from(container.querySelectorAll("select"));
    // Employment type, how often you are paid, tax region and student loan plan (the check-in
    // day is in Settings).
    expect(selects).toHaveLength(4);
    for (const select of selects) {
      // The @repo/ui Select wraps its <select> with a chevron icon; a bare one has neither.
      expect(select.parentElement?.querySelector("svg")).not.toBeNull();
    }
  });

  it("saves a name when the field is left, only if it changed, with this tab's fields only", async () => {
    render(
      <ProfileSections profile={{ ...DEFAULT_PROFILE, firstName: "John", lastName: "Doe" }} />,
    );
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    const first = screen.getByTestId("first-name-input");
    fireEvent.blur(first);
    expect(mockUpdateProfile).not.toHaveBeenCalled();

    fireEvent.change(first, { target: { value: "Johnny" } });
    fireEvent.blur(first);
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(1));
    const payload = mockUpdateProfile.mock.calls[0][0];
    expect(payload).toEqual({ firstName: "Johnny" });
  });

  it("saves a name on Enter", async () => {
    render(<ProfileSections profile={{ ...DEFAULT_PROFILE, lastName: "Doe" }} />);
    const last = screen.getByTestId("last-name-input");
    fireEvent.change(last, { target: { value: "Smith" } });
    fireEvent.keyDown(last, { key: "Enter" });
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith(
        expect.objectContaining({ lastName: "Smith" }),
      ),
    );
  });

  it("raises a Saved toast after a save", async () => {
    render(
      <ToastProvider>
        <ProfileSections profile={DEFAULT_PROFILE} />
      </ToastProvider>,
    );
    fireEvent.change(screen.getByLabelText(/where do you pay tax/i), {
      target: { value: "WALES" },
    });
    expect(await screen.findByText(PROFILE_SAVED_MESSAGE)).toBeDefined();
  });

  it("never resends the country or currency with another change", async () => {
    render(<ProfileSections profile={{ ...DEFAULT_PROFILE, country: "IE", currency: "EUR" }} />);
    const first = screen.getByTestId("first-name-input");
    fireEvent.change(first, { target: { value: "A" } });
    fireEvent.blur(first);
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalled());
    const [payload] = mockUpdateProfile.mock.calls[0] ?? [];
    expect(payload).not.toHaveProperty("country");
    expect(payload).not.toHaveProperty("currency");
  });

  it("puts the saved value back and says so on the card when a save fails", async () => {
    mockUpdateProfile.mockRejectedValueOnce(new Error("boom"));
    render(<ProfileSections profile={{ ...DEFAULT_PROFILE, firstName: "John" }} />);
    const first = screen.getByTestId("first-name-input") as HTMLInputElement;
    fireEvent.change(first, { target: { value: "Zed" } });
    fireEvent.blur(first);
    const alert = await screen.findByTestId("profile-details-error");
    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.textContent).toBe(PROFILE_SAVE_FAILED);
    await waitFor(() => expect(first.value).toBe("John"));
  });

  it("saves region and student loan as soon as they change (E23 D-4-C)", async () => {
    render(<ProfileSections profile={{ ...DEFAULT_PROFILE, taxRegion: null }} />);
    const region = screen.getByLabelText(/where do you pay tax/i) as HTMLSelectElement;
    const loan = screen.getByLabelText(/student loan plan/i) as HTMLSelectElement;
    expect(region.value).toBe("");
    expect(loan.value).toBe("");
    fireEvent.change(region, { target: { value: "SCOTLAND" } });
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith(
        expect.objectContaining({ taxRegion: "SCOTLAND" }),
      ),
    );
    fireEvent.change(loan, { target: { value: "NONE" } });
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith(
        expect.objectContaining({ studentLoanPlans: [] }),
      ),
    );
  });

  it("keeps several stored student loan plans: saving a name does not send them", async () => {
    render(
      <ProfileSections
        profile={{ ...DEFAULT_PROFILE, studentLoanPlans: ["PLAN_2", "POSTGRAD"] }}
      />,
    );
    const loan = screen.getByLabelText(/student loan plan/i) as HTMLSelectElement;
    expect(loan.selectedOptions[0]?.textContent).toBe("Plan 2 and Postgraduate loan");
    const first = screen.getByTestId("first-name-input");
    fireEvent.change(first, { target: { value: "A" } });
    fireEvent.blur(first);
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(1));
    expect(mockUpdateProfile.mock.calls[0][0]).not.toHaveProperty("studentLoanPlans");
  });

  it("clearing a stored region saves null", async () => {
    render(<ProfileSections profile={{ ...DEFAULT_PROFILE, taxRegion: "WALES" }} />);
    fireEvent.change(screen.getByLabelText(/where do you pay tax/i), { target: { value: "" } });
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith(expect.objectContaining({ taxRegion: null })),
    );
  });

  it("leaves the name fields empty when no name is saved, with no placeholder", () => {
    render(<ProfileSections profile={{ ...DEFAULT_PROFILE, firstName: null, lastName: null }} />);
    const last = screen.getByTestId("last-name-input") as HTMLInputElement;
    expect(last.value).toBe("");
    expect(last.getAttribute("placeholder")).toBeNull();
  });
  it("saves once when Enter is followed by leaving the field", async () => {
    let resolve: () => void = () => {};
    mockUpdateProfile.mockImplementationOnce(
      () =>
        new Promise<void>((r) => {
          resolve = r;
        }),
    );
    render(<ProfileSections profile={{ ...DEFAULT_PROFILE, firstName: "John" }} />);
    const first = screen.getByTestId("first-name-input");
    fireEvent.change(first, { target: { value: "Jon" } });
    fireEvent.keyDown(first, { key: "Enter" });
    fireEvent.blur(first);
    resolve();
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(1));
  });
  it("has an age and pay section after your details that saves through the profile", async () => {
    render(<ProfileSections profile={{ ...DEFAULT_PROFILE, annualSalary: null }} />);
    const headings = screen.getAllByRole("heading").map((h) => h.textContent);
    expect(headings.indexOf("Your age and pay")).toBe(headings.indexOf("Your details") + 1);
    expect(document.getElementById("settings-age-and-pay")).not.toBeNull();
    const salary = screen.getByLabelText("Yearly salary before tax");
    fireEvent.change(salary, { target: { value: "48000" } });
    fireEvent.blur(salary);
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledWith({ annualSalary: 48_000 }));
  });

  it("holds facts about you, in order, and leaves how the app behaves to Settings", () => {
    render(<ProfileSections profile={DEFAULT_PROFILE} />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Your details",
      "Your age and pay",
      "How we work out your tax",
      "Security",
    ]);
    for (const moved of [
      "What you use",
      "Partner mode",
      "What counts in your net worth",
      "Motion",
    ]) {
      expect(screen.queryByRole("heading", { name: moved })).toBeNull();
    }
    expect(screen.queryByRole("switch", { name: "Self Assessment" })).toBeNull();
  });

  it("does not send a renter to the mortgage page", () => {
    render(<ProfileSections profile={{ ...DEFAULT_PROFILE, housingStatus: "renting" }} />);
    expect(screen.queryByRole("link", { name: "Your mortgage" })).toBeNull();
    expect(screen.getByRole("link", { name: "Your pension" })).toBeDefined();
  });
});

describe("<ProfileSections /> by country", () => {
  it("shows the tax details in the UK and leaves them out elsewhere", () => {
    const { unmount } = render(<ProfileSections profile={DEFAULT_PROFILE} />);
    expect(document.getElementById("settings-tax-basis")).not.toBeNull();
    unmount();
    render(<ProfileSections profile={{ ...DEFAULT_PROFILE, country: "IE" }} />);
    expect(document.getElementById("settings-tax-basis")).toBeNull();
  });
});
