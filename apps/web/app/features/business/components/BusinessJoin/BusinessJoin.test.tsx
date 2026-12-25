import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { BusinessJoin } from "./BusinessJoin";
import type { BusinessJoinProps } from "./BusinessJoin";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const INVITATION = {
  business: "Acme Ltd",
  ownerName: "Alex",
  name: "Priya",
  role: "bookkeeper" as const,
};
const show = (props: Partial<BusinessJoinProps> = {}) => {
  const element = (
    <BusinessJoin
      invitation={INVITATION}
      joining={false}
      linkMark="abc"
      outcome="ready"
      {...props}
    />
  );
  render(<RouterProvider router={createMemoryRouter([{ path: "/", element }])} />);
};

describe("<BusinessJoin />", () => {
  it("says whose business it is, as whom, and what the others see, before the button", () => {
    show();
    expect(screen.getByText("Alex has invited you to join Acme Ltd.")).toBeDefined();
    expect(screen.getByText(/You would join as Priya/)).toBeDefined();
    expect(screen.getByText(/They never see your own money/)).toBeDefined();
    expect(screen.getByRole("button", { name: "Join the business" })).toHaveProperty(
      "disabled",
      false,
    );
  });

  it("holds the button while joining", () => {
    show({ joining: true });
    expect(screen.getByRole("button", { name: "Joining…" })).toHaveProperty("disabled", true);
  });

  it.each([
    ["unusable", "This link cannot be used"],
    ["already", "You already have a business"],
    ["busy", "We could not check this link"],
  ] as const)("%s has no button to accept", (outcome, title) => {
    show({ outcome, invitation: null });
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
