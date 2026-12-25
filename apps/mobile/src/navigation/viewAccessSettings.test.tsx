import type { FeatureKey } from "@flump/api-contract";
import { screen, waitFor } from "@testing-library/react-native";
import { OPEN } from "../components/ViewAccessSection/ViewAccessSection.states";
import { fakeApi, withApi } from "../data/fakeApi";
import { fakeApp, renderWithSession } from "../testing/fakeAppSession";
import { DataSettingsPage } from "./settingsPages";
import { ShellContext } from "./shell";

jest.mock("react-native-purchases", () => ({ __esModule: true, default: {} }));

/** Settings, Data as the app wires it, for a person who gave one access. */
async function showDataPage({
  features,
  offline,
}: {
  features: Array<FeatureKey>;
  offline: boolean;
}) {
  const api = fakeApi({
    "GET /features": () => ({ features }),
    "GET /view-access": () => ({ items: [OPEN], taxYears: [] }),
  });
  const shell = {
    offline,
    signOut: () => {},
    retry: () => {},
    marketingOrigin: "https://site.test.invalid",
    webAppOrigin: "https://app.test.invalid",
  };
  await renderWithSession(
    withApi(
      <ShellContext.Provider value={shell}>
        <DataSettingsPage />
      </ShellContext.Provider>,
      api.client,
    ).ui,
    fakeApp(offline ? { status: "restoredOffline" } : undefined),
  );
  return () => api.calls.map(({ path }) => path);
}

const STOP = { name: "Stop access for sam@example.com" };
const GIVE = { name: "Give or change access" };

describe("Settings, Data: view-only access", () => {
  beforeEach(() => jest.useRealTimers());

  it("lists who can look, with Stop and no way to give more, while the area is off", async () => {
    const asked = await showDataPage({ features: [], offline: false });
    expect(await screen.findByRole("button", STOP)).toBeOnTheScreen();
    await waitFor(() => expect(asked()).toContain("/features"));
    expect(screen.queryByRole("link", GIVE)).toBeNull();
  });

  it("offers giving it on the website while the area is on", async () => {
    await showDataPage({ features: ["viewAccess"], offline: false });
    expect(await screen.findByRole("link", GIVE)).toBeOnTheScreen();
  });

  it("asks for nothing and shows nothing offline", async () => {
    const asked = await showDataPage({ features: ["viewAccess"], offline: true });
    expect(screen.getByTestId("data-settings")).toBeOnTheScreen();
    expect(screen.queryByTestId("view-access")).toBeNull();
    expect(asked()).not.toContain("/view-access");
  });
});
