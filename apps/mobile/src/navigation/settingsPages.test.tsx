import type { EntitlementsResponse } from "@flump/api-contract";
import { render, screen } from "@testing-library/react-native";
import type { PlanActionProps } from "../components/PlanAction/PlanAction";
import { usePlusPurchase } from "../features/plus/usePlusPurchase";
import type { SettingsSecurityProps } from "../screens/SettingsSecurity/SettingsSecurity";
import { SecuritySettingsPage } from "./settingsPages";

jest.mock("react-native-purchases", () => ({ __esModule: true, default: {} }));
jest.mock("../features/plus/usePlusPurchase", () => ({ usePlusPurchase: jest.fn() }));
jest.mock("./shell", () => ({
  ...jest.requireActual<typeof import("./shell")>("./shell"),
  useShell: () => ({ offline: false }),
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
    expect(usePlusPurchase).toHaveBeenCalled();
  });
});
