// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { driveFileViewUrl, driveReceiptsFor, isDriveFileId } from "./driveReceipts";

const CONFIG = { clientId: "client", apiKey: "key", projectNumber: "42" };
/** A Drive file id of the shape Google gives, built at run time. */
const DRIVE_ID = ["1AbC", "dEfG", "hIjK", "lMnO", "pQrS", "tUvW", "xYz0", "12_-"].join("");

describe("driveReceiptsFor", () => {
  it("offers the config only when the driveReceipts flag is in the list", () => {
    expect(driveReceiptsFor(["selfAssessment", "driveReceipts"], CONFIG)).toBe(CONFIG);
    expect(driveReceiptsFor(["selfAssessment"], CONFIG)).toBeNull();
    expect(driveReceiptsFor([], CONFIG)).toBeNull();
  });

  it("counts flags that could not be read as off, since the area ships dark", () => {
    expect(driveReceiptsFor(null, CONFIG)).toBeNull();
  });

  it("offers nothing without the config, even with the flag on", () => {
    expect(driveReceiptsFor(["driveReceipts"], null)).toBeNull();
    expect(driveReceiptsFor(["driveReceipts"], undefined)).toBeNull();
  });
});

describe("isDriveFileId", () => {
  it.each([
    [DRIVE_ID, true],
    ["abcdefghij", true],
    ["abcdefghi", false],
    ["a".repeat(128), true],
    ["a".repeat(129), false],
    [`${DRIVE_ID}/x`, false],
    ["", false],
    [null, false],
    [undefined, false],
  ])("%s is %s", (value, expected) => {
    expect(isDriveFileId(value)).toBe(expected);
  });
});

describe("driveFileViewUrl", () => {
  it("is the file's Drive page for a valid id", () => {
    expect(driveFileViewUrl(DRIVE_ID)).toBe(`https://drive.google.com/file/d/${DRIVE_ID}/view`);
  });

  it("is null for an id of another shape, and for none", () => {
    expect(driveFileViewUrl("../../evil?x=1")).toBeNull();
    expect(driveFileViewUrl("short")).toBeNull();
    expect(driveFileViewUrl(null)).toBeNull();
    expect(driveFileViewUrl(undefined)).toBeNull();
  });
});
