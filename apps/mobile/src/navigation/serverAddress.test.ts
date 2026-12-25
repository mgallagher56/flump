import { aiServerAddress } from "./serverAddress";

describe("aiServerAddress", () => {
  it("adds the path once, whatever the address ends in", () => {
    expect(aiServerAddress("https://api.test.invalid")).toBe("https://api.test.invalid/mcp");
    expect(aiServerAddress("https://api.test.invalid//")).toBe("https://api.test.invalid/mcp");
    expect(aiServerAddress(undefined)).toBeUndefined();
  });
});
