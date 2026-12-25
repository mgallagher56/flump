import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { ViewJoin } from "./ViewJoin";
import type { ViewJoinProps } from "./ViewJoin";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const PROPS: ViewJoinProps = {
  email: "sam@example.com",
  linkMark: "mark",
  opening: false,
  outcome: "ready",
  privacyHref: "https://flump.example/privacy",
  signedIn: true,
  supportEmail: "help@example.com",
};
const show = (props: Partial<ViewJoinProps> = {}) => {
  const router = createMemoryRouter([{ path: "/", element: <ViewJoin {...PROPS} {...props} /> }]);
  return render(<RouterProvider router={router} />);
};

/** The page as its route draws it, with the server's answers on two buttons. */
const Answered = () => {
  const [outcome, setOutcome] = useState<ViewJoinProps["outcome"]>("ready");
  return (
    <>
      <ViewJoin {...PROPS} outcome={outcome} />
      <button onClick={() => setOutcome("busy")} type="button">
        Refuse
      </button>
      <button onClick={() => setOutcome("ready")} type="button">
        Start again
      </button>
    </>
  );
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

  it("puts focus on a refusal, announces it, and goes back to the card's heading", () => {
    render(<RouterProvider router={createMemoryRouter([{ path: "/", element: <Answered /> }])} />);
    expect(document.activeElement).toBe(document.body);
    fireEvent.click(screen.getByRole("button", { name: "Refuse" }));
    expect(screen.getByRole("alert").textContent).toContain("We could not open this link");
    expect(document.activeElement).toBe(screen.getByRole("alert"));
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    expect(document.activeElement?.textContent).toBe("Someone has shared their finances with you");
  });

  it("leaves focus alone on a page that opens with a refusal", () => {
    show({ outcome: "unusable" });
    expect(document.activeElement).toBe(document.body);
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
