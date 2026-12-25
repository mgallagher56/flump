import type { EntitlementsResponse } from "@flump/api-contract";
import { render, screen, userEvent } from "@testing-library/react-native";
import type { ReactNode } from "react";
import type { PlanActionProps } from "../components/PlanAction/PlanAction";
import type { ReceiptReadingSettingProps } from "../components/ReceiptReadingSetting/ReceiptReadingSetting";
import { loadUmamiConfig } from "../config";
import type { RolloutFeatures } from "../data/features";
import { VISIT_COUNTING_OFF_KEY } from "../device/storageKeys";
import { plusPurchases } from "../features/plus/plusPurchases";
import { usePlusPurchase } from "../features/plus/usePlusPurchase";
import type { SettingsPlanProps } from "../screens/SettingsPlan/SettingsPlan";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { DataSettingsPage, PlanSettingsPage } from "./settingsPages";

jest.mock("react-native-purchases", () => ({ __esModule: true, default: {} }));
jest.mock("../features/plus/usePlusPurchase", () => ({ usePlusPurchase: jest.fn() }));
jest.mock("./shell", () => ({
  ...jest.requireActual<typeof import("./shell")>("./shell"),
  useShell: () => ({ offline: false, marketingOrigin: "https://flump.example" }),
}));

/** The plan SettingsPlan has read: null while "Your plan" is hidden or not read yet. */
let mockPlanShown: EntitlementsResponse | null = null;
let mockFeatures: RolloutFeatures = null;
let mockProfile: { country: string } | undefined;
const mockPlanPage = jest.fn((_props: SettingsPlanProps) => null);
const mockPlanAction = jest.fn((_props: PlanActionProps) => null);

jest.mock("../screens/SettingsPlan/SettingsPlan", () => ({
  // Draws the plan slot only once a plan is read, as PlanSection does inside the plus area.
  SettingsPlan: (props: SettingsPlanProps) => {
    mockPlanPage(props);
    return mockPlanShown && props.planAction ? props.planAction(mockPlanShown, () => {}) : null;
  },
}));
jest.mock("../components/PlanAction/PlanAction", () => {
  const { View: MockView } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    PlanAction: (props: PlanActionProps) => {
      mockPlanAction(props);
      return <MockView testID="plan-action" accessibilityLabel={String(props.store.available)} />;
    },
  };
});

jest.mock("../config", () => ({
  ...jest.requireActual<typeof import("../config")>("../config"),
  loadUmamiConfig: jest.fn(),
}));
jest.mock("../data/features", () => ({
  ...jest.requireActual<typeof import("../data/features")>("../data/features"),
  useFeatures: () => mockFeatures,
}));
jest.mock("../data/profile", () => ({
  ...jest.requireActual<typeof import("../data/profile")>("../data/profile"),
  useProfile: () => ({ data: mockProfile }),
}));
jest.mock("../data/ask", () => ({
  askFlagOn: () => false,
  useAskClient: () => null,
}));
const mockReceiptClient = { status: jest.fn(), setConsent: jest.fn(), read: jest.fn() };
jest.mock("../data/receiptReading", () => ({ useReceiptReadingClient: () => mockReceiptClient }));
jest.mock("../components/ReceiptReadingSetting/ReceiptReadingSetting", () => ({
  ReceiptReadingSetting: (props: ReceiptReadingSettingProps) => mockReceiptReadingSetting(props),
}));
jest.mock("../components/AiAnswersSetting/AiAnswersSetting", () => ({
  AiAnswersSetting: () => null,
}));
const mockReceiptReadingSetting = jest.fn((_props: ReceiptReadingSettingProps) => null);
// Draws only the visit count and receipt reading slots, as the page puts them.
jest.mock("../screens/DataSettings/DataSettings", () => ({
  DataSettings: (slots: { visitCount?: ReactNode; receiptReading?: ReactNode }) => [
    slots.visitCount,
    slots.receiptReading,
  ],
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
  asked: false,
  packages: null,
  packagesForTwo: null,
  loading: false,
  busy: false,
  problem: null,
  purchase: jest.fn(),
  restore: jest.fn(),
  refreshEntitlements: jest.fn(),
  seePlans: jest.fn(),
  reload: jest.fn(),
};

describe("PlanSettingsPage", () => {
  beforeEach(() => {
    jest.mocked(usePlusPurchase).mockReset().mockReturnValue(store);
    mockPlanShown = null;
    mockFeatures = null;
    mockProfile = undefined;
    mockPlanAction.mockClear();
  });

  it.each([true, false])("offers Plus only in a build with a store key (%s)", async (hasKey) => {
    const isAvailable = jest.spyOn(plusPurchases, "isAvailable").mockReturnValue(hasKey);
    await render(<PlanSettingsPage />);
    expect(mockPlanPage).toHaveBeenLastCalledWith(expect.objectContaining({ canBuy: hasKey }));
    isAvailable.mockRestore();
  });

  it.each([
    ["the invoices alone while the switches are unread", null, "GB", { invoices: true }],
    ["receipts in the UK", ["selfAssessment"], "GB", { receipts: true }],
    ["no Self Assessment receipts elsewhere", ["selfAssessment"], "IE", {}],
  ] as const)("names %s", async (_what, features, country, on) => {
    mockPlanShown = { plus: false, until: null, source: null, shared: false };
    mockFeatures = features;
    mockProfile = { country };
    await render(<PlanSettingsPage />);
    expect(mockPlanAction.mock.lastCall?.[0].benefits).toEqual({
      charts: [],
      plans: false,
      goalOrder: false,
      connectAi: false,
      invoices: false,
      receipts: false,
      ...on,
    });
  });

  it("does not set up the store while Your plan is hidden or not read", async () => {
    await render(<PlanSettingsPage />);
    expect(screen.queryByTestId("plan-action")).toBeNull();
    expect(usePlusPurchase).not.toHaveBeenCalled();
  });

  it("sets up the store once Your plan shows a read plan", async () => {
    mockPlanShown = { plus: false, until: null, source: null, shared: false };
    await render(<PlanSettingsPage />);
    expect(screen.getByTestId("plan-action")).toHaveAccessibleName("true");
    expect(usePlusPurchase).toHaveBeenCalled();
    expect(store.seePlans).not.toHaveBeenCalled();
  });
});

const showDataPage = () =>
  render(
    <ThemeProvider scheme="light">
      <DataSettingsPage />
    </ThemeProvider>,
  );

it("DataSettingsPage: gives the receipt reading switch the app's own calls", async () => {
  await showDataPage();
  expect(mockReceiptReadingSetting.mock.calls[0]?.[0]).toEqual({
    client: mockReceiptClient,
    offline: false,
  });
});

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
