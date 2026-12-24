import { router } from "expo-router";
import { openSetupStep } from "./setupSteps";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));

describe("openSetupStep", () => {
  it("opens set-up for its own step, tabs for Budget and Accounts, and pages for the rest", () => {
    openSetupStep("setup");
    openSetupStep("budget");
    openSetupStep("tax");
    expect(router.push).toHaveBeenNthCalledWith(1, "/onboarding");
    expect(router.navigate).toHaveBeenCalledWith("/budget");
    expect(router.push).toHaveBeenNthCalledWith(2, {
      pathname: "/page/[key]",
      params: { key: "tax" },
    });
  });
});
