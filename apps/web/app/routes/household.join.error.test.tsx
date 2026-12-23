import { RECENT_LOGIN } from "@flump/copy/conflict";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";

const loaderData = vi.hoisted(() => ({ value: { outcome: "unusable" } }));
const actionData = vi.hoisted((): { value: { outcome: string } | undefined } => ({
  value: undefined,
}));

vi.mock("react-router", async () => ({
  ...(await vi.importActual<object>("react-router")),
  useLoaderData: () => loaderData.value,
  useActionData: () => actionData.value,
  useNavigation: () => ({ state: "idle" }),
  useFetcher: () => ({ state: "idle", submit: vi.fn() }),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
  Form: ({ children, ...props }: { children: ReactNode }) => <form {...props}>{children}</form>,
}));

import HouseholdJoinRoute from "./household.join._index";

describe("household join outcome rendering", () => {
  it.each([
    { outcome: "unusable", heading: "This link cannot be used" },
    { outcome: "already", heading: "You are already in a household" },
    { outcome: "busy", heading: "We could not check this link" },
  ] as const)(
    "uses the still, figure-free not-found-app picture with no orbs on the $outcome outcome",
    ({ outcome, heading }) => {
      loaderData.value = { outcome };
      const { container } = render(<HouseholdJoinRoute />);
      expect(screen.getByRole("heading", { level: 1, name: heading })).toBeDefined();
      const svg = container.querySelector('svg[data-variant="document"]');
      expect(svg).not.toBeNull();
      expect(svg?.getAttribute("data-scene")).toBe("not-found-app");
      expect(svg?.hasAttribute("data-scene-settle")).toBe(false);
      const drawnText = [...(svg?.querySelectorAll("text") ?? [])].map((t) => t.textContent);
      expect(drawnText).toEqual(["Where next?", "Home", "Accounts"]);
      expect(drawnText).not.toContain("Example");
      expect(container.querySelectorAll("[data-orb-tone]")).toHaveLength(0);
    },
  );
});

describe("household join page, before joining", () => {
  it("says nothing is shared, that either person can stop or leave, and that Flump tells nobody", () => {
    loaderData.value = { outcome: "ready" };
    render(<HouseholdJoinRoute />);
    expect(screen.getByRole("button", { name: "Join household" })).toBeDefined();
    for (const line of [
      "You will see the name of the other person, and they will see yours. Joining shares none of your figures: you choose what to share afterwards.",
      "Either of you can stop sharing or leave at any time. Flump does not tell the other person.",
      "Only accept a link given to you directly.",
    ]) {
      expect(screen.getByText(line)).toBeDefined();
    }
  });

  it("an old sign-in: says to sign in again, with the button, and Join stays", () => {
    loaderData.value = { outcome: "ready" };
    actionData.value = { outcome: "signInAgain" };
    render(<HouseholdJoinRoute />);
    expect(screen.getByRole("alert").textContent).toContain(RECENT_LOGIN);
    expect(screen.getByRole("button", { name: "Sign in again" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Join household" })).toBeDefined();
    actionData.value = undefined;
  });
});
