import type { PhoneTabKey } from "@flump/api-contract";
import { renderHook } from "@testing-library/react-native";
import { offBarPagePath, useTabsForLinks } from "./linkedTab";

const mockTabs = {
  activeKeys: new Set<PhoneTabKey>(),
  waiting: false,
  features: null,
  profile: { data: null },
};

jest.mock("./phoneTabs", () => ({
  ...jest.requireActual<object>("./phoneTabs"),
  usePhoneTabs: () => mockTabs,
}));

const tabsAre = async (keys: Array<PhoneTabKey>, waiting = false) => {
  mockTabs.activeKeys = new Set(keys);
  mockTabs.waiting = waiting;
  await renderHook(() => useTabsForLinks());
};

it("leaves every link alone until the profile has said which tabs are on the bar", async () => {
  expect(offBarPagePath("flump://debt")).toBeUndefined();
  await tabsAre(["savings"], true);
  expect(offBarPagePath("flump://debt")).toBeUndefined();
});

it.each([
  ["flump://debt", "/page/debt"],
  ["flump:///debt/", "/page/debt"],
  ["/mortgage", "/page/mortgage"],
  ["flump://invoicing?log=1", "/page/invoicing?log=1"],
  // On the bar, always a tab, not a tab route, or a page further in.
  ["flump://savings", undefined],
  ["flump://budget?setup=common", undefined],
  ["flump://accounts", undefined],
  // The row of the area's pages opens it in the tabs, as its first page is on the bar.
  ["flump://pension", undefined],
  ["flump://settings", undefined],
  ["flump://page/debt", undefined],
  ["flump://accounts/history", undefined],
  ["flump://", undefined],
])("%s goes to %s", async (link, page) => {
  await tabsAre(["accounts", "takeHome", "savings"]);
  expect(offBarPagePath(link)).toBe(page);
});
