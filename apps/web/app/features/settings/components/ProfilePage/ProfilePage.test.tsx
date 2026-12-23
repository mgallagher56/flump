import { expectPageRules } from "@repo/ui/testing";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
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

  it("holds your details, age and pay (at the anchor the phone app links to), tax and Partner mode", () => {
    render(<ProfilePage initialProfile={profile} />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Your details",
      "Your age and pay",
      "How we work out your tax",
      "Partner mode",
    ]);
    expect(document.getElementById("settings-age-and-pay")).not.toBeNull();
    expect(screen.getByTestId<HTMLInputElement>("first-name-input").value).toBe("Jane");
  });

  it("links to Settings beside the heading, in the app's router", async () => {
    const router = createMemoryRouter(
      [
        { path: "/app/profile", element: <ProfilePage initialProfile={profile} /> },
        { path: "/app/settings", element: <p>Settings page</p> },
      ],
      { initialEntries: ["/app/profile"] },
    );
    render(<RouterProvider router={router} />);
    const link = screen.getByRole("link", { name: "Settings" });
    expect(link.getAttribute("href")).toBe("/app/settings");
    fireEvent.click(link);
    await waitFor(() => expect(router.state.location.pathname).toBe("/app/settings"));
    expect(screen.getByText("Settings page")).toBeDefined();
  });

  it("saves Partner mode from the page", async () => {
    render(<ProfilePage initialProfile={profile} />);
    fireEvent.click(screen.getByRole("switch", { name: "Show joint ownership and your share" }));
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith(
        expect.objectContaining({ partnerMode: true }),
      ),
    );
  });
});
