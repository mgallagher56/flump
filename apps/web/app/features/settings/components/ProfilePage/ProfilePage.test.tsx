import { expectPageRules } from "@repo/ui/testing";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import { ProfilePage } from "./ProfilePage";

const mockUpdateProfile = vi.fn().mockResolvedValue(undefined);

vi.mock("~/hooks/useUserProfile", async () => {
  const actual: typeof import("~/hooks/useUserProfile") =
    await vi.importActual("~/hooks/useUserProfile");
  return {
    ...actual,
    useUserProfile: () => ({ profile: actual.DEFAULT_PROFILE, updateProfile: mockUpdateProfile }),
  };
});

const profile = { ...DEFAULT_PROFILE, id: "u1", firstName: "Jane", lastName: "Doe" };

describe("<ProfilePage />", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateProfile.mockResolvedValue(undefined);
  });

  it("has one h1 'Profile', no hero, no save button and no page tabs", () => {
    const { container } = render(<ProfilePage initialProfile={profile} />);
    const h1s = screen.getAllByRole("heading", { level: 1 });
    expect(h1s.map((h) => h.textContent)).toEqual(["Profile"]);
    expect(container.querySelector('[data-tone="hero"]')).toBeNull();
    expect(screen.queryByRole("tablist", { name: /sections/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    expectPageRules(container);
  });

  it("holds your details, age and pay (at the anchor the phone app links to), tax and Security", () => {
    render(<ProfilePage initialProfile={profile} />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Your details",
      "Your age and pay",
      "How we work out your tax",
      "Security",
    ]);
    expect(document.getElementById("settings-age-and-pay")).not.toBeNull();
    expect(screen.getByTestId<HTMLInputElement>("first-name-input").value).toBe("Jane");
  });
});
