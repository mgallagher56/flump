import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { TicketClose } from "./TicketClose";

describe("TicketClose", () => {
  it("is a band named by its question, with one line, the waitlist and the sign-in line", () => {
    render(<TicketClose tone="card" />);
    const band = screen.getByRole("region", { name: "Get Flump when it opens" });
    expect(band.getAttribute("data-tone-band")).toBe("card");
    expect(screen.getByRole("heading", { level: 2 }).id).toBe("feature-cta-title");
    expect(
      screen.getByText("Flump is invite-only while it is tested. Join the waitlist for a place."),
    ).toBeDefined();
    const card = screen.getByTestId("feature-final-cta");
    expect(
      within(card)
        .getAllByRole("link")
        .map((a) => a.textContent),
    ).toEqual(["Join the waitlist", "Sign in"]);
    const preview = within(card).getByRole("link", { name: "Join the waitlist" });
    expect(preview.getAttribute("href")).toMatch(/\/login$/);
    expect(preview.getAttribute("data-variant")).toBe("primary");
    expect(within(card).getByTestId("invite-sign-in").textContent).toBe(
      "Have an invite link? Sign in.",
    );
    expect(within(card).getByRole("link", { name: "Sign in" }).getAttribute("href")).toMatch(
      /\/login$/,
    );
    expect(within(card).queryByText(/request an invite/i)).toBeNull();
  });

  it("shows prototype 10's gathered stack (owner, 28 Nov 2026), its Example tags in real text, hidden from assistive technology", () => {
    render(<TicketClose tone="card" />);
    const card = screen.getByTestId("feature-final-cta");
    const stack = within(card).getByTestId("close-stack");
    expect(stack.getAttribute("aria-hidden")).toBe("true");
    expect(stack.querySelectorAll("[data-close-piece]")).toHaveLength(6);
    expect(within(stack).getAllByText("Example", { exact: true })).toHaveLength(6);
    expect(card.querySelector("[data-testid='getting-started-ticket']")).toBeNull();
    expect(card.querySelector("[data-scene='onboarding']")).toBeNull();
  });

  it("takes another picture in its slot", () => {
    render(<TicketClose picture={<p>Another picture</p>} tone="card" />);
    const card = screen.getByTestId("feature-final-cta");
    expect(within(card).getByText("Another picture")).toBeDefined();
    expect(within(card).queryByTestId("close-stack")).toBeNull();
  });

  it("takes its own line and title id, for a page that needs them", () => {
    render(<TicketClose text="Start with your salary." titleId="pay-cta-title" tone="card" />);
    const band = screen.getByRole("region", { name: "Get Flump when it opens" });
    expect(screen.getByRole("heading", { level: 2 }).id).toBe("pay-cta-title");
    expect(band.getAttribute("aria-labelledby")).toBe("pay-cta-title");
    expect(screen.getByText("Start with your salary.")).toBeDefined();
    expect(
      screen.queryByText("Flump is invite-only while it is tested. Join the waitlist for a place."),
    ).toBeNull();
  });

  it("takes the tone it is given", () => {
    render(<TicketClose tone="canvas" />);
    expect(
      screen
        .getByRole("region", { name: "Get Flump when it opens" })
        .getAttribute("data-tone-band"),
    ).toBe("canvas");
  });
});
