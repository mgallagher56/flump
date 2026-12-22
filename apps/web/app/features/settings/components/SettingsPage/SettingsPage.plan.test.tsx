import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { ADMIN_PLUS_LABEL } from "~/features/plus/components/PlanSection/PlanSection";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import { SettingsPage } from "./SettingsPage";

// The Plan tab posts through fetchers; the global setup stubs parts of react-router.
vi.mock("react-router", async () => await vi.importActual("react-router"));

describe("<SettingsPage /> plan tab", () => {
  it("offers the owner's Plus switch to an admin only, whatever state the loader sent", () => {
    for (const isBetaAdmin of [true, false]) {
      const router = createMemoryRouter(
        [
          {
            path: "/app/settings",
            element: (
              <SettingsPage
                adminPlusEnabled
                initialProfile={DEFAULT_PROFILE}
                isBetaAdmin={isBetaAdmin}
                plan={{ plus: true, until: null, source: "manual", shared: false }}
              />
            ),
          },
        ],
        { initialEntries: ["/app/settings?tab=plan"] },
      );
      const { unmount } = render(
        <RolloutFeaturesContext.Provider value={["plus"]}>
          <RouterProvider router={router} />
        </RolloutFeaturesContext.Provider>,
      );
      expect(screen.queryAllByRole("switch", { name: ADMIN_PLUS_LABEL })).toHaveLength(
        isBetaAdmin ? 1 : 0,
      );
      unmount();
    }
  });
});
