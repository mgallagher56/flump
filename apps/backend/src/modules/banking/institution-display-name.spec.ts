import { describe, expect, it } from "vite-plus/test";
import { institutionDisplayName } from "./institution-display-name";

describe("institutionDisplayName", () => {
  it("names the two banks the provider registry offers", () => {
    expect(institutionDisplayName("monzo")).toBe("Monzo Bank");
    expect(institutionDisplayName("starling")).toBe("Starling Bank");
  });

  it("looks the id up case-insensitively", () => {
    expect(institutionDisplayName("Monzo")).toBe("Monzo Bank");
    expect(institutionDisplayName("STARLING")).toBe("Starling Bank");
  });

  it("falls back to the id itself, as given, for an unknown bank", () => {
    expect(institutionDisplayName("Acme-Bank")).toBe("Acme-Bank");
  });

  it("never returns an inherited object property", () => {
    expect(institutionDisplayName("constructor")).toBe("constructor");
    expect(institutionDisplayName("toString")).toBe("toString");
  });
});
