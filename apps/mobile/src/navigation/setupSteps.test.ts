import { router } from "expo-router";
import { openSetupStep } from "./setupSteps";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));

describe("openSetupStep", () => {
  it("opens tabs for Budget and Accounts, and pages for the rest", () => {
    openSetupStep("budget");
    openSetupStep("tax");
    expect(router.navigate).toHaveBeenCalledWith("/budget");
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/page/[key]",
      params: { key: "tax" },
    });
  });
});
