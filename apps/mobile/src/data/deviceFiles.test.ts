import { createDownloadResumable } from "expo-file-system/legacy";
import { createDeviceFiles } from "./deviceFiles";

jest.mock("expo-file-system/legacy", () => ({
  cacheDirectory: "file:///cache/",
  createDownloadResumable: jest.fn(() => ({ downloadAsync: mockDownloadAsync })),
  FileSystemSessionType: { FOREGROUND: 1 },
}));

const mockDownloadAsync = jest.fn();
const URL = "https://api.test.invalid/v1/business/year-pack";
const download = () =>
  createDeviceFiles().download(URL, "file:///cache/a.zip", { Authorization: "Bearer a" });

describe("download", () => {
  it("answers with the status and headers", async () => {
    mockDownloadAsync.mockResolvedValueOnce({ status: 200, headers: { a: "b" } });
    expect(await download()).toEqual({ status: 200, headers: { a: "b" } });
    expect(createDownloadResumable).toHaveBeenCalledWith(URL, "file:///cache/a.zip", {
      headers: { Authorization: "Bearer a" },
      sessionType: 1,
    });
  });

  it("fails when the answer is cut off or cancelled", async () => {
    mockDownloadAsync.mockRejectedValueOnce(new Error("unexpected end of stream"));
    await expect(download()).rejects.toThrow("unexpected end of stream");
    mockDownloadAsync.mockResolvedValueOnce(undefined);
    await expect(download()).rejects.toThrow("cancelled");
  });
});
