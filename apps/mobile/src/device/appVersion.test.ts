import { appVersion } from "./appVersion";

const mockExpoConfig = jest.fn<{ version?: string } | null, []>();
// A getter: the factory runs before this file's constants exist (jest.mock is hoisted).
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mockExpoConfig();
    },
  },
}));

describe("appVersion", () => {
  it("reads the version from the app config", () => {
    mockExpoConfig.mockReturnValue({ version: "9.8.7" });
    expect(appVersion()).toBe("9.8.7");
  });

  it('says "0.0.0" when the config has no version or cannot be read', () => {
    mockExpoConfig.mockReturnValue({});
    expect(appVersion()).toBe("0.0.0");
    mockExpoConfig.mockReturnValue(null);
    expect(appVersion()).toBe("0.0.0");
  });
});
