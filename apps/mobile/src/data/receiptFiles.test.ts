import { RECEIPT_MIME_TYPES } from "@flump/api-contract";
import {
  businessReceiptPath,
  createCacheDiscard,
  createReceiptDownload,
  discardReceiptFiles,
  prepareReceipt,
  RECEIPT_PICKER_TYPES,
  shareReceipt,
  taxReceiptPath,
} from "./receiptFiles";
import type { OpenedReceiptImage, PickedReceipt, ReceiptNative } from "./receiptFiles";

const MIB = 1024 * 1024;

const picked = (over: Partial<PickedReceipt>): PickedReceipt => ({
  uri: "file:///cache/picked",
  name: "receipt.png",
  mimeType: "image/png",
  size: 10,
  source: "files",
  ...over,
});

/**
 * A stand-in for the phone: an image of the size given whose JPEGs are the sizes given, one per
 * quality tried (null: the phone cannot say), with every draw, discard and close recorded.
 */
function phone(width: number, height: number, jpegSizes: Array<number | null>) {
  const draws: Array<{ width: number; height: number; quality: number }> = [];
  const discarded: Array<string> = [];
  const sizes = new Map<string, number | null>();
  let closed = false;
  const image: OpenedReceiptImage = {
    width,
    height,
    toJpeg: async (w, h, quality) => {
      draws.push({ width: w, height: h, quality });
      const uri = `file:///cache/manipulated/${draws.length}.jpg`;
      sizes.set(uri, jpegSizes[draws.length - 1] ?? null);
      return { uri };
    },
    close: () => {
      closed = true;
    },
  };
  const native: ReceiptNative = {
    openImage: async () => image,
    sizeOf: async (uri) => sizes.get(uri) ?? null,
    discard: async (uri) => {
      discarded.push(uri);
    },
  };
  return { native, draws, discarded, isClosed: () => closed };
}

const unreadable: ReceiptNative = {
  openImage: async () => {
    throw new Error("not an image");
  },
  sizeOf: async () => null,
  discard: async () => undefined,
};

const pdfNamed = (name: string | null) =>
  prepareReceipt(picked({ mimeType: "application/pdf", name }), unreadable);

const pdfSized = (size: number) =>
  prepareReceipt(
    picked({ mimeType: "application/pdf", name: "invoice.pdf", size, uri: "file:///a.pdf" }),
    unreadable,
  );

describe("prepareReceipt", () => {
  it("refuses types the API does not take, in web's words", async () => {
    for (const mimeType of ["image/heic-sequence", "image/gif", "text/plain", null]) {
      await expect(prepareReceipt(picked({ mimeType }), unreadable)).resolves.toEqual({
        kind: "refused",
        error: "Use a PNG, JPEG, WebP or PDF file.",
      });
    }
  });

  it("refuses a PDF with no name or a name over 255 characters, and keeps one of exactly 255", async () => {
    const nameError = {
      kind: "refused",
      error: "Use a file with a name of 255 characters or fewer.",
    };
    // 251 + ".pdf" is 255 characters, the most kept; 252 + ".pdf" is 256.
    await expect(pdfNamed("")).resolves.toEqual(nameError);
    await expect(pdfNamed(null)).resolves.toEqual(nameError);
    await expect(pdfNamed(`${"a".repeat(251)}.pdf`)).resolves.toMatchObject({ kind: "ready" });
    await expect(pdfNamed(`${"a".repeat(252)}.pdf`)).resolves.toEqual(nameError);
  });

  it("sends a PDF as it is up to 4 MiB, and refuses one byte more", async () => {
    // 4 MiB = 4 x 1,048,576 = 4,194,304 bytes.
    await expect(pdfSized(4_194_304)).resolves.toEqual({
      kind: "ready",
      file: { uri: "file:///a.pdf", name: "invoice.pdf", mimeType: "application/pdf" },
    });
    await expect(pdfSized(4_194_305)).resolves.toEqual({
      kind: "refused",
      error: "This PDF is larger than 4 MB. Use a smaller file.",
    });
  });

  it("asks the phone for a PDF's size when the picker gives none", async () => {
    const native: ReceiptNative = { ...unreadable, sizeOf: async () => 5 * MIB };
    await expect(
      prepareReceipt(picked({ mimeType: "application/pdf", name: "a.pdf", size: null }), native),
    ).resolves.toMatchObject({ kind: "refused" });
  });

  it("draws a phone photo again at 2,000 px as a JPEG with its name ending .jpg", async () => {
    const p = phone(4032, 3024, [800_000]);
    const result = await prepareReceipt(
      picked({ name: "IMG_0042.png", mimeType: "image/png" }),
      p.native,
    );
    // 4032 x 3024 scaled by 2000 / 4032 is 2000 x 1500; the first quality fits.
    expect(p.draws).toEqual([{ width: 2000, height: 1500, quality: 0.82 }]);
    expect(result).toEqual({
      kind: "ready",
      file: {
        uri: "file:///cache/manipulated/1.jpg",
        name: "IMG_0042.jpg",
        mimeType: "image/jpeg",
        sourceUri: "file:///cache/picked",
      },
    });
    expect(p.isClosed()).toBe(true);
  });

  it.each(["image/heic", "image/heif"])(
    "takes %s as input to the redraw and sends a JPEG",
    async (mimeType) => {
      const p = phone(4032, 3024, [800_000]);
      const result = await prepareReceipt(
        picked({ name: "IMG_0042.HEIC", mimeType, source: "photos" }),
        p.native,
      );
      expect(p.draws).toEqual([{ width: 2000, height: 1500, quality: 0.82 }]);
      expect(result).toEqual({
        kind: "ready",
        file: {
          uri: "file:///cache/manipulated/1.jpg",
          name: "IMG_0042.jpg",
          mimeType: "image/jpeg",
          sourceUri: "file:///cache/picked",
        },
      });
    },
  );

  it("refuses a HEIC photo whose name is too long or the phone cannot open, in web's words", async () => {
    await expect(
      prepareReceipt(picked({ mimeType: "image/heic", name: "a".repeat(256) }), unreadable),
    ).resolves.toEqual({
      kind: "refused",
      error: "Use a file with a name of 255 characters or fewer.",
    });
    await expect(prepareReceipt(picked({ mimeType: "image/heif" }), unreadable)).resolves.toEqual({
      kind: "refused",
      error: "We could not open this image. Try another file.",
    });
  });

  it("offers the file picker the contract's types and the two HEIC types, and no others", () => {
    expect([...RECEIPT_PICKER_TYPES]).toEqual([...RECEIPT_MIME_TYPES, "image/heic", "image/heif"]);
    // The contract's list is the stored types: the phone-only types are not added to it.
    expect([...RECEIPT_MIME_TYPES]).not.toContain("image/heic");
  });

  it("names a camera photo with no name receipt.jpg", async () => {
    const p = phone(1000, 800, [100]);
    await expect(
      prepareReceipt(picked({ name: null, mimeType: "image/jpeg", source: "camera" }), p.native),
    ).resolves.toMatchObject({ kind: "ready", file: { name: "receipt.jpg" } });
  });

  it("steps down the qualities until a JPEG fits under 2 MiB, discarding each that did not", async () => {
    // 2 MiB = 2,097,152 bytes: one byte over twice, then exactly at the cap.
    const p = phone(1000, 800, [2_097_153, 2_097_153, 2_097_152]);
    const result = await prepareReceipt(picked({}), p.native);
    expect(p.draws.map((d) => d.quality)).toEqual([0.82, 0.7, 0.6]);
    expect(p.discarded).toEqual([
      "file:///cache/manipulated/1.jpg",
      "file:///cache/manipulated/2.jpg",
    ]);
    expect(result).toMatchObject({
      kind: "ready",
      file: { uri: "file:///cache/manipulated/3.jpg" },
    });
  });

  it("refuses an image still too large at the lowest quality, in web's words", async () => {
    const p = phone(1000, 800, [3 * MIB, 3 * MIB, 3 * MIB]);
    await expect(prepareReceipt(picked({}), p.native)).resolves.toEqual({
      kind: "refused",
      error: "We could not make this image small enough. Try another file.",
    });
    // The three JPEGs that did not fit, then the picker's copy.
    expect(p.discarded).toEqual([
      "file:///cache/manipulated/1.jpg",
      "file:///cache/manipulated/2.jpg",
      "file:///cache/manipulated/3.jpg",
      "file:///cache/picked",
    ]);
    expect(p.isClosed()).toBe(true);
  });

  it("removes the picker's copy of every file it refuses, and of none it accepts", async () => {
    const removed: Array<string> = [];
    const native: ReceiptNative = {
      ...unreadable,
      sizeOf: async () => 5 * MIB,
      discard: async (uri) => {
        removed.push(uri);
      },
    };
    const refusals = [
      picked({ uri: "file:///cache/a.gif", mimeType: "image/gif" }),
      picked({ uri: "file:///cache/b.pdf", mimeType: "application/pdf", name: "" }),
      picked({
        uri: "file:///cache/c.pdf",
        mimeType: "application/pdf",
        name: "c.pdf",
        size: null,
      }),
      picked({ uri: "file:///cache/d.png" }),
    ];
    for (const file of refusals) {
      await expect(prepareReceipt(file, native)).resolves.toMatchObject({ kind: "refused" });
    }
    expect(removed).toEqual([
      "file:///cache/a.gif",
      "file:///cache/b.pdf",
      "file:///cache/c.pdf",
      "file:///cache/d.png",
    ]);

    removed.length = 0;
    await expect(
      prepareReceipt(
        picked({
          uri: "file:///cache/ok.pdf",
          mimeType: "application/pdf",
          name: "ok.pdf",
          size: 1,
        }),
        native,
      ),
    ).resolves.toMatchObject({ kind: "ready" });
    expect(removed).toEqual([]);
  });

  it("refuses an image the phone cannot open, in web's words", async () => {
    await expect(prepareReceipt(picked({}), unreadable)).resolves.toEqual({
      kind: "refused",
      error: "We could not open this image. Try another file.",
    });
  });
});

const CACHE = "file:///cache/";

describe("createCacheDiscard", () => {
  const setUp = (cacheDirectory: string | null = CACHE) => {
    const remove = jest.fn(async () => undefined);
    return { remove, discard: createCacheDiscard({ cacheDirectory, remove }) };
  };

  it.each([
    `${CACHE}ImagePicker/abc.jpg`,
    `${CACHE}DocumentPicker/def.pdf`,
    `${CACHE}ImageManipulator/ghi.jpg`,
  ])("removes %s, inside the cache folder", async (uri) => {
    const { remove, discard } = setUp();
    await discard(uri);
    expect(remove).toHaveBeenCalledWith(uri);
  });

  it.each([
    ["the documents folder", "file:///documents/receipt.pdf"],
    ["the photo library's own file", "ph://ABCD-1234/L0/001"],
    ["a folder that only starts like the cache", "file:///cache-other/x.jpg"],
    ["the cache folder itself", CACHE],
    ["a path that climbs out of the cache", `${CACHE}ImagePicker/../../documents/x.pdf`],
    ["a path that climbs out, encoded", `${CACHE}ImagePicker/%2e%2E/%2e%2e/documents/x.pdf`],
    ["a path that ends by climbing", `${CACHE}ImagePicker/..`],
    ["an empty URI", ""],
  ])("refuses %s", async (_name, uri) => {
    const { remove, discard } = setUp();
    await discard(uri);
    expect(remove).not.toHaveBeenCalled();
  });

  it("keeps a file whose name merely contains two dots", async () => {
    const { remove, discard } = setUp();
    await discard(`${CACHE}ImagePicker/receipt..final.jpg`);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("removes nothing off a phone, where there is no cache folder", async () => {
    const { remove, discard } = setUp(null);
    await discard(`${CACHE}ImagePicker/abc.jpg`);
    expect(remove).not.toHaveBeenCalled();
  });

  it("takes a cache folder given with no trailing slash", async () => {
    const { remove, discard } = setUp("file:///cache");
    await discard("file:///cache/ImagePicker/abc.jpg");
    await discard("file:///cache-other/abc.jpg");
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("never throws when the phone will not remove it", async () => {
    const remove = jest.fn(async () => {
      throw new Error("busy");
    });
    await expect(
      createCacheDiscard({ cacheDirectory: CACHE, remove })(`${CACHE}ImagePicker/a.jpg`),
    ).resolves.toBeUndefined();
  });
});

describe("discardReceiptFiles", () => {
  it("removes the file to upload and the picker's copy it was made from", async () => {
    const discard = jest.fn(async () => undefined);
    await discardReceiptFiles(
      { uri: `${CACHE}ImageManipulator/1.jpg`, sourceUri: `${CACHE}ImagePicker/1.heic` },
      discard,
    );
    expect(discard.mock.calls).toEqual([
      [`${CACHE}ImageManipulator/1.jpg`],
      [`${CACHE}ImagePicker/1.heic`],
    ]);
  });

  it("removes a PDF, which has no other copy, once", async () => {
    const discard = jest.fn(async () => undefined);
    await discardReceiptFiles({ uri: `${CACHE}DocumentPicker/1.pdf` }, discard);
    await discardReceiptFiles(
      { uri: `${CACHE}DocumentPicker/2.pdf`, sourceUri: `${CACHE}DocumentPicker/2.pdf` },
      discard,
    );
    expect(discard).toHaveBeenCalledTimes(2);
  });
});

/** The export's file calls, in memory: each download answers with the next status given. */
function memoryFiles(statuses: Array<number | "offline">) {
  const files = new Set<string>();
  const downloads: Array<{ url: string; to: string; headers: Record<string, string> }> = [];
  return {
    files,
    downloads,
    api: {
      cacheDirectory: CACHE,
      makeDirectory: jest.fn(async () => undefined),
      download: jest.fn(async (url: string, to: string, headers: Record<string, string>) => {
        downloads.push({ url, to, headers });
        const status = statuses.shift();
        if (status === "offline" || status === undefined) {
          throw new Error("offline");
        }
        files.add(to);
        return { status, headers: {} };
      }),
      remove: jest.fn(async (uri: string) => {
        files.delete(uri);
      }),
    },
  };
}

function session(tokens: Array<string | null>, refreshed: "refreshed" | "ended" | "retryable") {
  let token = tokens.shift() ?? null;
  return {
    getAccessToken: () => token,
    refresh: jest.fn(async () => {
      token = tokens.shift() ?? null;
      return refreshed;
    }),
  };
}

describe("createReceiptDownload", () => {
  it("downloads to the cache's receipts folder with the bearer token and no-store", async () => {
    const fs = memoryFiles([200]);
    const { download } = createReceiptDownload({
      apiBaseUrl: "https://api.example.test/",
      session: session(["token-a"], "refreshed"),
      files: fs.api,
      clientHeader: "mobile/1.0.0 (ios)",
    });
    const result = await download(taxReceiptPath("rec 1"), "image/png");
    expect(fs.downloads[0]?.url).toBe("https://api.example.test/v1/tax-records/rec%201/receipt");
    expect(fs.downloads[0]?.headers).toEqual({
      Authorization: "Bearer token-a",
      "Cache-Control": "no-store",
      "X-Flump-Client": "mobile/1.0.0 (ios)",
    });
    expect(result.kind).toBe("ready");
    const uri = result.kind === "ready" ? result.uri : "";
    expect(uri.startsWith(`${CACHE}receipts/`)).toBe(true);
    expect(uri.endsWith(".png")).toBe(true);
    expect(fs.api.makeDirectory).toHaveBeenCalledWith(`${CACHE}receipts/`);
  });

  // The extensions iOS prefers (UTType.preferredFilenameExtension): any other makes expo-sharing
  // stage a second copy of the receipt for the share sheet.
  it.each([
    ["image/jpeg", "jpeg"],
    ["image/png", "png"],
    ["image/webp", "webp"],
    ["application/pdf", "pdf"],
  ])("names a %s receipt .%s, so the share sheet needs no second copy", async (type, extension) => {
    const fs = memoryFiles([200]);
    const { download } = createReceiptDownload({
      apiBaseUrl: "https://api.example.test",
      session: session(["token-a"], "refreshed"),
      files: fs.api,
    });
    await download(taxReceiptPath("rec-1"), type);
    expect(fs.downloads[0]?.to.split(".").at(-1)).toBe(extension);
  });

  it("asks for a business payment's receipt at its own address", async () => {
    const fs = memoryFiles([200]);
    const { download } = createReceiptDownload({
      apiBaseUrl: "https://a.test",
      session: session(["t"], "refreshed"),
      files: fs.api,
    });
    await download(businessReceiptPath("pay 1"), "image/png");
    expect(fs.downloads[0]?.url).toBe("https://a.test/v1/business/payments/pay%201/receipt");
  });

  it("on a 401 refreshes once and tries again with the fresh token", async () => {
    const fs = memoryFiles([401, 200]);
    const s = session(["old", "fresh"], "refreshed");
    const { download } = createReceiptDownload({
      apiBaseUrl: "https://a.test",
      session: s,
      files: fs.api,
    });
    await expect(download(taxReceiptPath("r1"), "application/pdf")).resolves.toMatchObject({
      kind: "ready",
    });
    expect(s.refresh).toHaveBeenCalledTimes(1);
    expect(fs.downloads.map((d) => d.headers.Authorization)).toEqual([
      "Bearer old",
      "Bearer fresh",
    ]);
    // The 401's body was removed; only the good file is left.
    expect(fs.files.size).toBe(1);
  });

  it("says the session ended when the refresh ends it", async () => {
    const fs = memoryFiles([401]);
    const { download } = createReceiptDownload({
      apiBaseUrl: "https://a.test",
      session: session(["old"], "ended"),
      files: fs.api,
    });
    await expect(download(taxReceiptPath("r1"), "image/jpeg")).resolves.toEqual({ kind: "ended" });
    expect(fs.files.size).toBe(0);
  });

  it("fails, leaving no file, on another status or no connection", async () => {
    for (const status of [404, 500, "offline"] as const) {
      const fs = memoryFiles([status]);
      const { download } = createReceiptDownload({
        apiBaseUrl: "https://a.test",
        session: session(["t"], "refreshed"),
        files: fs.api,
      });
      await expect(download(taxReceiptPath("r1"), "image/jpeg")).resolves.toEqual({
        kind: "failed",
      });
      expect(fs.files.size).toBe(0);
    }
  });

  it("removes only a file inside the receipts folder", async () => {
    const fs = memoryFiles([]);
    const { discard } = createReceiptDownload({
      apiBaseUrl: "https://a.test",
      session: session(["t"], "refreshed"),
      files: fs.api,
    });
    await discard(`${CACHE}receipts/receipt-1.jpg`);
    await discard(`${CACHE}exports/other.json`);
    await discard("file:///documents/receipts/x.jpg");
    expect(fs.api.remove.mock.calls).toEqual([[`${CACHE}receipts/receipt-1.jpg`]]);
  });
});

describe("shareReceipt", () => {
  it("hands the file to the share sheet with its type", async () => {
    const share = { isAvailable: jest.fn(async () => true), share: jest.fn(async () => undefined) };
    await expect(shareReceipt(share, "file:///r.pdf", "application/pdf")).resolves.toBe("shared");
    expect(share.share).toHaveBeenCalledWith("file:///r.pdf", {
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
    });
  });

  it("fails when the sheet is not there or the type is not a receipt type", async () => {
    const off = { isAvailable: jest.fn(async () => false), share: jest.fn(async () => undefined) };
    await expect(shareReceipt(off, "file:///r.jpg", "image/jpeg")).resolves.toBe("failed");
    const on = { isAvailable: jest.fn(async () => true), share: jest.fn(async () => undefined) };
    await expect(shareReceipt(on, "file:///r.gif", "image/gif")).resolves.toBe("failed");
    expect(on.share).not.toHaveBeenCalled();
  });
});
