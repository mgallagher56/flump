import { preparePicture } from "./pictureFile";
import type { OpenedPicture, PickedPicture, PictureNative } from "./pictureFile";

const picked = (over: Partial<PickedPicture> = {}): PickedPicture => ({
  uri: "file:///cache/ImagePicker/photo",
  mimeType: "image/jpeg",
  size: 1000,
  ...over,
});

function phone(width: number, height: number, base64: Array<string>, size: number | null = null) {
  const draws: Array<Parameters<OpenedPicture["draw"]>> = [];
  const discarded: Array<string> = [];
  const close = jest.fn();
  const open = jest.fn(async () => ({
    width,
    height,
    draw: async (...args: Parameters<OpenedPicture["draw"]>) => {
      draws.push(args);
      return { uri: `file:///cache/drawn/${draws.length}`, base64: base64[draws.length - 1] ?? "" };
    },
    close,
  }));
  const native: PictureNative = {
    open,
    sizeOf: async () => size,
    discard: async (uri) => {
      discarded.push(uri);
    },
  };
  return { native, draws, discarded, open, close };
}

const TOO_LARGE = { kind: "refused", error: "Image size must be less than 5MB." };
const UNREADABLE = {
  kind: "refused",
  error: "We could not process that image. Try another one.",
};

describe("preparePicture", () => {
  it("draws a photo again as a JPEG 512 long, and leaves no file behind", async () => {
    const p = phone(1024, 512, ["YWJj"]);
    await expect(preparePicture(picked(), p.native)).resolves.toEqual({
      kind: "chosen",
      dataUrl: "data:image/jpeg;base64,YWJj",
    });
    // 1,024 x 512 into 512: height 512 x 512 / 1,024 = 256.
    expect(p.draws).toEqual([[{ width: 512, height: 256 }, "image/jpeg", 0.85]]);
    expect(p.discarded).toEqual(["file:///cache/drawn/1", "file:///cache/ImagePicker/photo"]);
    expect(p.close).toHaveBeenCalledTimes(1);
  });

  it("an iPhone's HEIC goes as a JPEG and a PNG stays a PNG", async () => {
    const heic = phone(100, 100, ["YQ=="]);
    await expect(
      preparePicture(picked({ mimeType: "image/heic" }), heic.native),
    ).resolves.toMatchObject({ dataUrl: "data:image/jpeg;base64,YQ==" });
    const png = phone(100, 100, ["YQ=="]);
    await expect(
      preparePicture(picked({ mimeType: "image/png" }), png.native),
    ).resolves.toMatchObject({ dataUrl: "data:image/png;base64,YQ==" });
  });

  it("holds the picture to the 262,208 characters the server takes", async () => {
    // "data:image/jpeg;base64," is 23 characters: 262,208 - 23 = 262,185.
    const fits = phone(100, 100, ["a".repeat(262_185)]);
    await expect(preparePicture(picked(), fits.native)).resolves.toMatchObject({ kind: "chosen" });
    const over = phone(100, 100, ["a".repeat(262_186)]);
    await expect(preparePicture(picked(), over.native)).resolves.toEqual(UNREADABLE);
  });

  it("a PNG over what the server takes is drawn as a JPEG", async () => {
    const p = phone(100, 100, ["a".repeat(300_000), "YWJj"]);
    await expect(preparePicture(picked({ mimeType: "image/png" }), p.native)).resolves.toEqual({
      kind: "chosen",
      dataUrl: "data:image/jpeg;base64,YWJj",
    });
    expect(p.draws.map(([, type]) => type)).toEqual(["image/png", "image/jpeg"]);
  });

  it.each([
    ["exactly 5 MiB as the picker says", 5_242_880, null, { kind: "chosen" }],
    ["a byte over as the picker says", 5_242_881, null, TOO_LARGE],
    ["a byte over as the file says", null, 5_242_881, TOO_LARGE],
    ["of a size nobody says", null, null, { kind: "chosen" }],
  ])("a file %s", async (_name, size, onDisk, expected) => {
    const p = phone(100, 100, ["YQ=="], onDisk);
    await expect(preparePicture(picked({ size }), p.native)).resolves.toMatchObject(expected);
    expect(p.discarded).toContain("file:///cache/ImagePicker/photo");
  });

  it.each(["video/mp4", "application/pdf", null])("refuses a %s unopened", async (mimeType) => {
    const p = phone(100, 100, ["YQ=="]);
    await expect(preparePicture(picked({ mimeType }), p.native)).resolves.toEqual({
      kind: "refused",
      error: "Selected file must be an image.",
    });
    expect(p.open).not.toHaveBeenCalled();
    expect(p.discarded).toEqual(["file:///cache/ImagePicker/photo"]);
  });

  it("an image the phone cannot read is refused and its copy removed", async () => {
    const p = phone(100, 100, []);
    p.open.mockRejectedValue(new Error("not an image"));
    await expect(preparePicture(picked(), p.native)).resolves.toEqual(UNREADABLE);
    expect(p.discarded).toEqual(["file:///cache/ImagePicker/photo"]);
  });
});
