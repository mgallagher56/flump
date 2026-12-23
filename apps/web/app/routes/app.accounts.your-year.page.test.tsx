import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { HOLDINGS_ACCOUNTS } from "~/features/snapshot/fixtures";
import { YEARS_DETAILS, YEARS_NOW } from "~/features/your-year/fixtures";
import { revalidateRootData } from "~/services/conflict";
import YourYearRoute from "./app.accounts.your-year";

vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("~/services/backend-client.server", () => ({ loadWorkspaceSnapshot: vi.fn() }));
vi.mock("~/hooks/useUserProfile", () => ({
  useSavedProfile: () => null,
  useUserProfile: () => ({ profile: { yourYearHidden: null }, updateProfile: vi.fn() }),
}));

const Waiting = () => null;

it("shows another year without reading anything again, root data included", async () => {
  const rootLoader = vi.fn(() => null);
  const pageLoader = vi.fn(() => ({
    accounts: HOLDINGS_ACCOUNTS,
    accountDetails: YEARS_DETAILS,
    checkedIn: true,
    currentMonth: YEARS_NOW,
  }));
  const router = createMemoryRouter(
    [
      {
        path: "/",
        loader: rootLoader,
        shouldRevalidate: revalidateRootData,
        HydrateFallback: Waiting,
        Component: Outlet,
        children: [{ path: "your-year", loader: pageLoader, Component: YourYearRoute }],
      },
    ],
    { initialEntries: ["/your-year"] },
  );
  render(<RouterProvider router={router} />);
  await userEvent.selectOptions(await screen.findByLabelText("Year"), "2025");
  await waitFor(() =>
    expect(screen.getByTestId("hero-figure").textContent).toContain("Net worth change in 2025"),
  );
  expect(router.state.location.search).toBe("?year=2025");
  expect(rootLoader).toHaveBeenCalledTimes(1);
  expect(pageLoader).toHaveBeenCalledTimes(1);
});
