import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { ViewJoin } from "./ViewJoin";
import type { ViewJoinProps } from "./ViewJoin";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const show = (props: Partial<ViewJoinProps> = {}) => {
  const router = createMemoryRouter([
    {
      path: "/",
      element: (
        <ViewJoin
          email="sam@example.com"
          linkMark="mark"
          opening={false}
          outcome="ready"
          privacyHref="https://flump.example/privacy"
          signedIn
          supportEmail="help@example.com"
          {...props}
        />
      ),
    },
  ]);
  return render(<RouterProvider router={router} />);
};

describe("<ViewJoin />", () => {
  it("says who may open it, what is seen of them and what the figures are, before the button", () => {
    const { container } = show();
    expect(container.textContent).toContain("Only somebody signed in with the email address");
    expect(container.textContent).toContain("You are signed in as sam@example.com.");
    expect(container.textContent).toContain("the first and last day you looked");
    expect(container.textContent).toContain("No figure is advice.");
    const button = screen.getByRole("button", { name: "Look at their finances" });
    // Opening is a POST, so nothing opens by loading a page.
    expect(button.closest("form")?.getAttribute("method")).toBe("post");
    expect(container.querySelector<HTMLInputElement>('input[name="link"]')?.value).toBe("mark");
  });

  it("tells somebody signed out what is held and how to have it removed", () => {
    const { container } = show({ signedIn: false, email: null });
    expect(container.textContent).toContain("What we hold about you");
    expect(container.textContent).toContain("email help@example.com and we will remove it");
    expect(screen.getByRole("link", { name: "Privacy notice" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Sign in or create an account" }).getAttribute("href"),
    ).toBe("/login?returnTo=%2Fview%2Fjoin");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("sends a wrong address to sign in with another, without naming the right one", () => {
    const { container } = show({ outcome: "wrongEmail" });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "This link is for another email address",
    );
    expect(container.textContent).not.toContain("@");
    expect(screen.getByRole("button", { name: "Sign out and use another address" })).toBeTruthy();
  });

  it.each([
    ["busy", "We could not open this link"],
    ["unavailable", "We could not check your email address"],
  ] as const)("offers another try when %s", (outcome, title) => {
    show({ outcome });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
    expect(screen.getByRole("link", { name: "Try again" }).getAttribute("href")).toBe("/view/join");
  });

  it("says one thing for a link that cannot be used, and offers the list only when signed in", () => {
    show({ outcome: "unusable" });
    expect(screen.getByRole("link", { name: "Everyone who shares with you" })).toBeTruthy();
  });

  it("offers nothing more to somebody signed out", () => {
    show({ outcome: "unusable", signedIn: false, email: null });
    expect(screen.queryByRole("link")).toBeNull();
  });
});
