import { describe, expect, it } from "vite-plus/test";
import { processImageFile } from "./avatar";

describe("processImageFile", () => {
  it("rejects non-image files", async () => {
    const file = new File(["test"], "doc.txt", { type: "text/plain" });
    await expect(processImageFile(file)).rejects.toThrow("Selected file must be an image.");
  });

  it("rejects files larger than 5MB", async () => {
    const bigBlob = new Blob([new Uint8Array(6 * 1024 * 1024)]);
    const file = new File([bigBlob], "big.png", { type: "image/png" });
    await expect(processImageFile(file)).rejects.toThrow("Image size must be less than 5MB.");
  });

  it("processes valid image files", async () => {
    const file = new File(["fake-image-bytes"], "avatar.png", { type: "image/png" });
    const result = await processImageFile(file);
    expect(result).toBeDefined();
    expect(typeof result).toBe("string");
  });
});
