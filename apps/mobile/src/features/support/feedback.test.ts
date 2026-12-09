import { BUSINESS_DETAILS } from "@flump/business-details";
import { appVersion, feedbackMailto } from "./feedback";

describe("feedbackMailto", () => {
  it("writes to the support address with web's subject shape, the platform and the version", () => {
    // "Flump feedback [app-ios] [1.2.3]" encoded: spaces as %20, brackets as %5B and %5D.
    expect(feedbackMailto("1.2.3", "ios")).toBe(
      `mailto:${BUSINESS_DETAILS.supportEmail.value}?subject=Flump%20feedback%20%5Bapp-ios%5D%20%5B1.2.3%5D`,
    );
  });

  it("names Android when sent from Android", () => {
    expect(feedbackMailto("0.0.0", "android")).toContain("%5Bapp-android%5D");
  });
});

describe("appVersion", () => {
  it("reads the version from the app config", () => {
    // app.config.ts sets version "0.0.0" until the store release.
    expect(appVersion()).toBe("0.0.0");
  });
});
