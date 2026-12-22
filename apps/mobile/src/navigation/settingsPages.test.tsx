import type { EntitlementsResponse } from "@flump/api-contract";
import { render, screen, userEvent } from "@testing-library/react-native";
import type { ReactNode } from "react";
import type { PlanActionProps } from "../components/PlanAction/PlanAction";
import { loadUmamiConfig } from "../config";
import { VISIT_COUNTING_OFF_KEY } from "../device/storageKeys";
import { usePlusPurchase } from "../features/plus/usePlusPurchase";
import type { SettingsSecurityProps } from "../screens/SettingsSecurity/SettingsSecurity";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { DataSettingsPage, SecuritySettingsPage } from "./settingsPages";

jest.mock("react-native-purchases", () => ({ __esModule: true, default: {} }));
jest.mock("../features/plus/usePlusPurchase", () => ({ usePlusPurchase: jest.fn() }));
jest.mock("./shell", () => ({
  ...jest.requireActual<typeof import("./shell")>("./shell"),
  useShell: () => ({ offline: false, marketingOrigin: "https://flump.example" }),
  webLink: () => ({ url: "https://flump.test/app/profile?tab=security", exact: true }),
}));

/** The plan SettingsSecurity has read: null while "Your plan" is hidden or not read yet. */
let mockPlanShown: EntitlementsResponse | null = null;

jest.mock("../screens/SettingsSecurity/SettingsSecurity", () => ({
  // Draws the plan slot only once a plan is read, as PlanSection does inside the plus area.
  SettingsSecurity: ({ planAction }: SettingsSecurityProps) =>
    mockPlanShown && planAction ? planAction(mockPlanShown) : null,
}));
jest.mock("../components/PlanAction/PlanAction", () => {
  const { View: MockView } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    PlanAction: ({ store }: PlanActionProps) => (
      <MockView testID="plan-action" accessibilityLabel={String(store.available)} />
    ),
  };
});

jest.mock("../config", () => ({
  ...jest.requireActual<typeof import("../config")>("../config"),
  loadUmamiConfig: jest.fn(),
}));
jest.mock("../data/features", () => ({ useFeatures: () => null }));
jest.mock("../data/ask", () => ({ useAskClient: () => null }));
jest.mock("../components/AiAnswersSetting/AiAnswersSetting", () => ({
  AiAnswersSetting: () => null,
}));
// Draws only the visit count slot, as the page puts it.
jest.mock("../screens/DataSettings/DataSettings", () => ({
  DataSettings: ({ visitCount }: { visitCount?: ReactNode }) => visitCount ?? null,
}));
/**
 * The phone's secure store behind the app's one "Count my visits" choice. The choice is made once
 * per test file, so the one switch test that writes runs last.
 */
const mockSecureValues = new Map<string, string>();
const mockSecureStore = {
  getItem: (key: string) => mockSecureValues.get(key) ?? null,
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureValues.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureValues.delete(key);
  }),
};
jest.mock("../device/themePreference", () => ({
  ...jest.requireActual<typeof import("../device/themePreference")>("../device/themePreference"),
  deviceSecureStore: () => ({ store: mockSecureStore, accessible: 7 }),
}));

const store = {
  available: true,
  packages: null,
  loading: true,
  busy: false,
  problem: null,
  purchase: jest.fn(),
  restore: jest.fn(),
  refreshEntitlements: jest.fn(),
  reload: jest.fn(),
};

describe("SecuritySettingsPage", () => {
  beforeEach(() => {
    jest.mocked(usePlusPurchase).mockReset().mockReturnValue(store);
    mockPlanShown = null;
  });

  it("does not read the store's offering while Your plan is hidden or not read", async () => {
    await render(<SecuritySettingsPage />);
    expect(screen.queryByTestId("plan-action")).toBeNull();
    expect(usePlusPurchase).not.toHaveBeenCalled();
  });

  it("reads the store's offering once Your plan shows a read plan", async () => {
    mockPlanShown = { plus: false, until: null, source: null };
    await render(<SecuritySettingsPage />);
    expect(screen.getByTestId("plan-action")).toHaveAccessibleName("true");
    expect(usePlusPurchase).toHaveBeenLastCalledWith(true);
  });

  it("does not read the store's offering for someone who has Plus", async () => {
    mockPlanShown = { plus: true, until: null, source: "stripe" };
    await render(<SecuritySettingsPage />);
    expect(usePlusPurchase).toHaveBeenLastCalledWith(false);
  });
});

const showDataPage = () =>
  render(
    <ThemeProvider scheme="light">
      <DataSettingsPage />
    </ThemeProvider>,
  );

describe("DataSettingsPage: Count my visits", () => {
  const CONFIG = { origin: "https://stats.example", websiteId: "site" };

  it("leaves the switch out of a build that does not count visits", async () => {
    jest.mocked(loadUmamiConfig).mockReturnValue(null);
    await showDataPage();
    expect(screen.queryByTestId("visit-count-setting")).toBeNull();
  });

  it("shows the switch in a counting build, and pressing it stores the choice on the phone", async () => {
    jest.mocked(loadUmamiConfig).mockReturnValue(CONFIG);
    await showDataPage();
    const toggle = screen.getByRole("switch", { name: "Count my visits" });
    expect(toggle.props.accessibilityState.checked).toBe(true);
    await userEvent.setup().press(toggle);
    expect(mockSecureStore.setItemAsync.mock.calls).toEqual([
      [VISIT_COUNTING_OFF_KEY, "off", { keychainAccessible: 7 }],
    ]);
    expect(mockSecureValues.get(VISIT_COUNTING_OFF_KEY)).toBe("off");
    expect(
      screen.getByRole("switch", { name: "Count my visits" }).props.accessibilityState.checked,
    ).toBe(false);
  });
});
