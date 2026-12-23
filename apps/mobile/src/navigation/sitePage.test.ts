import { sitePage } from "./sitePage";

describe("sitePage", () => {
  it("marks a page of the site as opened from the app, before any place on the page", () => {
    expect(sitePage("https://site.test.invalid", "/terms")).toBe(
      "https://site.test.invalid/terms?app=1",
    );
    expect(sitePage("https://site.test.invalid/", "/cookies#counting-visits")).toBe(
      "https://site.test.invalid/cookies?app=1#counting-visits",
    );
  });
});
