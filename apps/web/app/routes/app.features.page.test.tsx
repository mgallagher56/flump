import { RECENT_LOGIN } from "@flump/copy/conflict";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import type { SignInAgainButtonProps } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import RolloutRoute from "./app.features";

vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("~/utils/auth.server", () => ({ getAuthSession: vi.fn() }));
vi.mock("~/features/settings/components/SignInAgainButton/SignInAgainButton", () => ({
  SignInAgainButton: ({ returnPath }: SignInAgainButtonProps) => (
    <button type="button">{`Sign in again to ${returnPath}`}</button>
  ),
}));

it("offers signing in again, back to the rollout page, when a change needs it", async () => {
  const feature = { key: "budget", state: "off", defaultState: "off", saved: false };
  const Stub = createRoutesStub([
    {
      path: "/app/features",
      Component: RolloutRoute,
      loader: () => ({
        features: [{ ...feature, updatedAt: null, reviews: [] }],
        today: "2026-12-16",
      }),
      action: () => ({ success: false, error: RECENT_LOGIN }),
    },
  ]);
  render(<Stub initialEntries={["/app/features"]} />);
  const states = await screen.findByRole("group", { name: "State of Budget" });
  fireEvent.click(within(states).getByRole("radio", { name: "Testers" }));
  expect(
    await screen.findByRole("button", { name: "Sign in again to /app/features" }),
  ).toBeDefined();
  expect(screen.getByText(RECENT_LOGIN)).toBeDefined();
});
