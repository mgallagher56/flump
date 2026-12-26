import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { ApproveSignIn } from "./ApproveSignIn";
import type { ApproveSignInProps } from "./ApproveSignIn";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const PROPS: ApproveSignInProps = {
  outcome: "ready",
  appName: "claude.ai",
  email: "sam@example.com",
  sharedNames: ["Budget", "Work log"],
  sharesDetails: false,
  mark: "mark",
  canAnswer: true,
  sending: null,
};
const draw = (element: React.ReactElement) =>
  render(<RouterProvider router={createMemoryRouter([{ path: "/", element }])} />);
const show = (props: Partial<ApproveSignInProps> = {}) =>
  draw(<ApproveSignIn {...PROPS} {...props} />);
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

const Answered = () => {
  const [outcome, setOutcome] = useState<ApproveSignInProps["outcome"]>("ready");
  return (
    <>
      <ApproveSignIn {...PROPS} outcome={outcome} />
      <button onClick={() => setOutcome("cancelled")} type="button">
        Answer
      </button>
    </>
  );
};

const Changing = () => {
  const [outcome, setOutcome] = useState<ApproveSignInProps["outcome"]>("ready");
  return (
    <>
      <ApproveSignIn {...PROPS} outcome={outcome} />
      <button type="button" onClick={() => setOutcome("unavailable")}>
        Fail
      </button>
      <button type="button" onClick={() => setOutcome("ready")}>
        Ask
      </button>
    </>
  );
};

describe("<ApproveSignIn />", () => {
  it("names the app, warns before saying what is shared, and says what the app will be able to do", () => {
    const { container } = show();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Connect claude.ai to Flump?",
    );
    const text = container.textContent;
    expect(text).toContain("You are signed in as sam@example.com.");
    expect(text.indexOf("If a link somebody sent you")).toBeGreaterThan(-1);
    expect(text.indexOf("If a link somebody sent you")).toBeLessThan(
      text.indexOf("Read what you share with AI: Budget, Work log."),
    );
    expect(text).not.toContain("See names and details.");
    expect(text).not.toContain("We cannot check this app's name.");
  });

  it("says when nobody has checked the app's name, and when it will see details", () => {
    const { container } = show({ appName: null, email: null, sharesDetails: true });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Connect an AI app to Flump?",
    );
    expect(container.textContent).toContain("We cannot check this app's name.");
    expect(container.textContent).toContain("See names and details.");
    expect(container.textContent).not.toContain("signed in as");
  });

  it("answers by a POST that says which sign-in it is about, with Cancel first and no focus moved", () => {
    const { container } = show();
    expect(document.activeElement).toBe(document.body);
    const buttons = screen.getAllByRole<HTMLButtonElement>("button");
    expect(buttons.map(({ name, value, type }) => [name, value, type])).toEqual([
      ["answer", "cancel", "submit"],
      ["answer", "approve", "submit"],
    ]);
    expect(button("Approve").closest("form")?.getAttribute("method")).toBe("post");
    expect(container.querySelector<HTMLInputElement>('input[name="signIn"]')?.value).toBe("mark");
  });

  it("holds both buttons until the page can send", () => {
    show({ canAnswer: false });
    expect([button("Cancel").disabled, button("Approve").disabled]).toEqual([true, true]);
  });

  it("holds the other button while an answer is sent", () => {
    const { unmount } = show({ sending: "approve" });
    expect(button("Cancel").disabled).toBe(true);
    unmount();
    show({ sending: "cancel" });
    expect(button("Approve").disabled).toBe(true);
  });

  it("announces what takes the question's place and moves there", () => {
    draw(<Answered />);
    fireEvent.click(button("Answer"));
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("You did not approve this sign-in");
    expect(document.activeElement).toBe(alert);
  });

  it.each([
    ["ended", "This sign-in has ended", null],
    ["cancelled", "You did not approve this sign-in", "/app/settings?tab=connect-ai"],
    ["needsData", "Choose what AI can use first", "/app/settings?tab=connect-ai#ai-data-access"],
    ["needsPlus", "Connect AI is part of Flump Plus", "/app/plus"],
    ["notAllowed", "This app cannot connect to Flump", "/app/settings?tab=connect-ai"],
    ["busy", "We could not connect this app", null],
    ["unavailable", "We could not connect this app", "/connect-app/approve"],
  ] as const)("when %s says so, with the one next step there is", (outcome, title, href) => {
    show({ outcome });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
    expect(screen.queryByRole("link")?.getAttribute("href") ?? null).toBe(href);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("moves focus on each change, back to the question too, and not on arrival", () => {
    draw(<Changing />);
    expect(document.activeElement).toBe(document.body);
    fireEvent.click(button("Fail"));
    expect(document.activeElement?.textContent).toContain("We could not connect this app");
    fireEvent.click(button("Ask"));
    expect(document.activeElement?.textContent).toBe("Connect claude.ai to Flump?");
  });

  it("offers to sign in again when the sign-in is not recent enough to approve", () => {
    show({ outcome: "signInAgain" });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Sign in again to approve this app",
    );
    expect(button("Sign in again").disabled).toBe(false);
  });

  it("says that the next page shows a made-up address", () => {
    expect(show().container.textContent).toContain("shows a made-up address in place of yours");
  });
});
