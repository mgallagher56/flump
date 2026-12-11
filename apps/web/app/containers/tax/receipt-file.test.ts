// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  jpegName,
  openReceiptImage,
  prepareReceiptFile,
  RECEIPT_ACCEPT,
  RECEIPT_IMAGE_READ_ERROR,
  RECEIPT_IMAGE_SIZE_ERROR,
  RECEIPT_NAME_ERROR,
  RECEIPT_PDF_SIZE_ERROR,
  RECEIPT_TYPE_ERROR,
  shrunkSize,
} from "./receipt-file";
import type { OpenedReceiptImage } from "./receipt-file";

const MIB = 1024 * 1024;
const fileOf = (name: string, type: string, size: number) =>
  new File([new Uint8Array(size)], name, { type });

/** A fake opened image whose JPEGs are the sizes given, one per quality tried. */
const fakeImage = (width: number, height: number, jpegSizes: Array<number | null>) => {
  const calls: Array<{ width: number; height: number; quality: number }> = [];
  let closed = false;
  const image: OpenedReceiptImage = {
    width,
    height,
    toJpeg: async (w, h, quality) => {
      calls.push({ width: w, height: h, quality });
      const size = jpegSizes[calls.length - 1];
      return size === null || size === undefined
        ? null
        : new Blob([new Uint8Array(size)], { type: "image/jpeg" });
    },
    close: () => {
      closed = true;
    },
  };
  return { open: async () => image, calls, isClosed: () => closed };
};

describe("shrunkSize", () => {
  it("brings the long edge down to 2,000 px and keeps the shape", () => {
    // 4032 x 3024 (a 12 MP phone photo): scale 2000 / 4032 = 0.49603...; 3024 x 0.49603 = 1500.
    expect(shrunkSize(4032, 3024)).toEqual({ width: 2000, height: 1500 });
    // Portrait: 3024 x 4032 the other way round.
    expect(shrunkSize(3024, 4032)).toEqual({ width: 1500, height: 2000 });
  });

  it("leaves an image at or under 2,000 px as it is, never enlarged", () => {
    expect(shrunkSize(2000, 1000)).toEqual({ width: 2000, height: 1000 });
    expect(shrunkSize(640, 480)).toEqual({ width: 640, height: 480 });
  });

  it("brings 2,001 px down to 2,000 and never makes a side 0", () => {
    // 2001 x 1: scale 2000 / 2001; the short side rounds to 1, not 0.
    expect(shrunkSize(2001, 1)).toEqual({ width: 2000, height: 1 });
  });
});

describe("jpegName", () => {
  it("swaps the ending for .jpg", () => {
    expect(jpegName("IMG_0042.HEIC.png")).toBe("IMG_0042.HEIC.jpg");
    expect(jpegName("till receipt.webp")).toBe("till receipt.jpg");
    expect(jpegName("scan")).toBe("scan.jpg");
    expect(jpegName(".png")).toBe("receipt.jpg");
  });
});

/** A 10-byte PDF with this name, prepared. */
const pdf = (name: string) => prepareReceiptFile(fileOf(name, "application/pdf", 10));

describe("prepareReceiptFile", () => {
  it("refuses types the API does not take", async () => {
    for (const type of ["image/svg+xml", "image/gif", "image/heic", ""]) {
      await expect(prepareReceiptFile(fileOf("r", type, 10))).resolves.toEqual({
        kind: "refused",
        error: RECEIPT_TYPE_ERROR,
      });
    }
  });

  it("refuses a file with no name or a name over 255 characters, and takes 255", async () => {
    await expect(pdf("")).resolves.toEqual({ kind: "refused", error: RECEIPT_NAME_ERROR });
    await expect(pdf("x".repeat(256))).resolves.toEqual({
      kind: "refused",
      error: RECEIPT_NAME_ERROR,
    });
    await expect(pdf("x".repeat(255))).resolves.toMatchObject({ kind: "ready" });
  });

  it("sends a PDF as it is, up to and including 4 MiB, and refuses one byte more", async () => {
    const reader = vi.fn();
    const atCap = fileOf("r.pdf", "application/pdf", 4 * MIB);
    const result = await prepareReceiptFile(atCap, reader);
    expect(result).toEqual({ kind: "ready", file: atCap });
    await expect(
      prepareReceiptFile(fileOf("r.pdf", "application/pdf", 4 * MIB + 1), reader),
    ).resolves.toEqual({ kind: "refused", error: RECEIPT_PDF_SIZE_ERROR });
    // A PDF is never opened as an image.
    expect(reader).not.toHaveBeenCalled();
  });

  it("draws an image again as a JPEG at 2,000 px, named .jpg, and closes it", async () => {
    const fake = fakeImage(4032, 3024, [900_000]);
    const result = await prepareReceiptFile(fileOf("photo.png", "image/png", 6 * MIB), fake.open);
    expect(fake.calls).toEqual([{ width: 2000, height: 1500, quality: 0.82 }]);
    if (result.kind === "refused") {
      throw new Error(result.error);
    }
    expect(result.file.name).toBe("photo.jpg");
    expect(result.file.type).toBe("image/jpeg");
    expect(result.file.size).toBe(900_000);
    expect(fake.isClosed()).toBe(true);
  });

  it("redraws a small image too, so its metadata never leaves the browser", async () => {
    const fake = fakeImage(800, 600, [120_000]);
    const result = await prepareReceiptFile(fileOf("r.jpg", "image/jpeg", 50_000), fake.open);
    expect(fake.calls).toEqual([{ width: 800, height: 600, quality: 0.82 }]);
    expect(result).toMatchObject({ kind: "ready" });
  });

  it("tries lower qualities until the JPEG is at most 2 MiB, the cap included", async () => {
    const fake = fakeImage(3000, 3000, [2 * MIB + 1, 2 * MIB]);
    const result = await prepareReceiptFile(fileOf("r.webp", "image/webp", 5 * MIB), fake.open);
    expect(fake.calls.map((c) => c.quality)).toEqual([0.82, 0.7]);
    expect(result.kind === "ready" && result.file.size).toBe(2 * MIB);
  });

  it("gives up when even the lowest quality is over 2 MiB", async () => {
    const over = 2 * MIB + 1;
    const fake = fakeImage(3000, 3000, [over, over, over]);
    await expect(
      prepareReceiptFile(fileOf("r.png", "image/png", 9 * MIB), fake.open),
    ).resolves.toEqual({ kind: "refused", error: RECEIPT_IMAGE_SIZE_ERROR });
    expect(fake.calls.map((c) => c.quality)).toEqual([0.82, 0.7, 0.6]);
    expect(fake.isClosed()).toBe(true);
  });

  it("says the image could not be opened when the browser cannot read or draw it", async () => {
    const unreadable = prepareReceiptFile(fileOf("r.png", "image/png", 10), async () => {
      throw new Error("not an image");
    });
    await expect(unreadable).resolves.toEqual({ kind: "refused", error: RECEIPT_IMAGE_READ_ERROR });
    const fake = fakeImage(10, 10, [null]);
    await expect(prepareReceiptFile(fileOf("r.png", "image/png", 10), fake.open)).resolves.toEqual({
      kind: "refused",
      error: RECEIPT_IMAGE_READ_ERROR,
    });
    expect(fake.isClosed()).toBe(true);
  });

  it("limits the picker to the allowed types", () => {
    expect(RECEIPT_ACCEPT).toBe("image/png,image/jpeg,image/webp,application/pdf");
  });
});

describe("openReceiptImage (the browser reader)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("applies the orientation tag, paints white under the image and encodes a JPEG", async () => {
    const bitmap = { width: 3024, height: 4032, close: vi.fn() };
    const createImageBitmap = vi.fn(async () => bitmap);
    const context = {
      fillStyle: "",
      imageSmoothingQuality: "",
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    };
    const jpeg = new Blob(["x"], { type: "image/jpeg" });
    const convertToBlob = vi.fn(async () => jpeg);
    class FakeOffscreenCanvas {
      constructor(
        readonly width: number,
        readonly height: number,
      ) {}
      getContext = () => context;
      convertToBlob = convertToBlob;
    }
    vi.stubGlobal("createImageBitmap", createImageBitmap);
    vi.stubGlobal("OffscreenCanvas", FakeOffscreenCanvas);

    const source = new Blob(["img"], { type: "image/jpeg" });
    const image = await openReceiptImage(source);
    expect(createImageBitmap).toHaveBeenCalledWith(source, { imageOrientation: "from-image" });
    expect([image.width, image.height]).toEqual([3024, 4032]);

    await expect(image.toJpeg(1500, 2000, 0.82)).resolves.toBe(jpeg);
    expect(context.fillStyle).toBe("white");
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 1500, 2000);
    expect(context.drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1500, 2000);
    expect(convertToBlob).toHaveBeenCalledWith({ type: "image/jpeg", quality: 0.82 });

    image.close();
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });
});
