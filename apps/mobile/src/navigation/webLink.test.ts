import { webLink } from "./webLink";

describe("webLink", () => {
  const marketingOrigin = "https://site.test.invalid";

  it("opens the page itself where the build knows the web app", () => {
    expect(
      webLink({ marketingOrigin, webAppOrigin: "https://app.test.invalid" }, "/app/tax"),
    ).toEqual({ url: "https://app.test.invalid/app/tax", exact: true });
  });

  it("otherwise the home page, marked as opened from the app", () => {
    expect(webLink({ marketingOrigin, webAppOrigin: null }, "/app/tax")).toEqual({
      url: "https://site.test.invalid/?app=1",
      exact: false,
    });
  });
});
