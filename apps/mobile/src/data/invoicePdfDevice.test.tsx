/**
 * The invoice PDF through the phone's own modules (S23 follow-ups ruling 3), with expo-print,
 * expo-sharing and expo-file-system mocked: the screen's hook prints A4 from the HTML, moves
 * expo-print's file into the cache `exports` folder, shares it as a PDF and deletes both files.
 */
import { renderHook } from "@testing-library/react-native";
import { requireOptionalNativeModule } from "expo";
import { deleteAsync, makeDirectoryAsync, moveAsync } from "expo-file-system/legacy";
import { printToFileAsync } from "expo-print";
import { isAvailableAsync, shareAsync } from "expo-sharing";
import { Platform } from "react-native";
import { isTouchForShareSheet } from "../device/shareSheet";
import { createPdfPrinter } from "./deviceFiles";
import { useInvoicePdfShare } from "./invoicingExport";

const CACHE = "file:///var/mobile/Containers/Data/Application/A1/Library/Caches/";
const PRINTED = `${CACHE}Print/6F9619FF-8B86-D011-B42D-00C04FC964FF.pdf`;

jest.mock("expo", () => ({ requireOptionalNativeModule: jest.fn(() => ({})) }));
jest.mock("expo-file-system/legacy", () => ({
  cacheDirectory: "file:///var/mobile/Containers/Data/Application/A1/Library/Caches/",
  deleteAsync: jest.fn(async () => {}),
  createDownloadResumable: jest.fn(),
  FileSystemSessionType: { FOREGROUND: 1 },
  makeDirectoryAsync: jest.fn(async () => {}),
  moveAsync: jest.fn(async () => {}),
  readAsStringAsync: jest.fn(),
  readDirectoryAsync: jest.fn(),
  writeAsStringAsync: jest.fn(),
}));
jest.mock("expo-print", () => ({
  printToFileAsync: jest.fn(async () => ({
    uri: "file:///var/mobile/Containers/Data/Application/A1/Library/Caches/Print/6F9619FF-8B86-D011-B42D-00C04FC964FF.pdf",
    numberOfPages: 1,
  })),
}));
jest.mock("expo-sharing", () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => {}),
}));

const ARTIFACT = { fileName: "invoice-INV-0001.pdf", html: "<!DOCTYPE html><p>INV-0001</p>" };
const SHARED = `${CACHE}exports/invoice-INV-0001.pdf`;
/** 15mm in points: iOS ignores CSS `@page` margins, so expo-print takes them as an option. */
const MARGIN_15MM = (15 / 25.4) * 72;

/** Runs `body` with `Platform.OS` set to `os`, putting the real value back after. */
async function onPlatform(os: "ios" | "android", body: () => Promise<void>) {
  const real = Platform.OS;
  Platform.OS = os;
  try {
    await body();
  } finally {
    Platform.OS = real;
  }
}

describe("the invoice PDF on the phone", () => {
  beforeEach(() => jest.clearAllMocks());

  it("keeps a tap beside the open share sheet off the page behind on an iPhone", async () => {
    await onPlatform("ios", async () => {
      let whileOpen = false;
      jest.mocked(shareAsync).mockImplementationOnce(async () => {
        whileOpen = isTouchForShareSheet();
      });
      const { result } = await renderHook(() => useInvoicePdfShare());
      await result.current(ARTIFACT);
      expect(whileOpen).toBe(true);
      expect(isTouchForShareSheet()).toBe(false);
    });
  });

  it("prints A4, moves the file into exports, shares it as a PDF and deletes both files", async () => {
    const { result } = await renderHook(() => useInvoicePdfShare());
    expect(await result.current(ARTIFACT)).toBe("shared");
    expect(printToFileAsync).toHaveBeenCalledWith(
      expect.objectContaining({ html: ARTIFACT.html, width: 595, height: 842 }),
    );
    expect(makeDirectoryAsync).toHaveBeenCalledWith(`${CACHE}exports/`, { intermediates: true });
    expect(moveAsync).toHaveBeenCalledWith({ from: PRINTED, to: SHARED });
    expect(shareAsync).toHaveBeenCalledWith(SHARED, {
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
    });
    expect(deleteAsync).toHaveBeenCalledWith(PRINTED, { idempotent: true });
    expect(deleteAsync).toHaveBeenCalledWith(SHARED, { idempotent: true });
  });

  it("gives iOS 15mm margins, as its printer ignores the stylesheet's @page margin", async () => {
    await onPlatform("ios", async () => {
      await createPdfPrinter().printToFile(ARTIFACT.html);
    });
    expect(printToFileAsync).toHaveBeenCalledWith({
      html: ARTIFACT.html,
      width: 595,
      height: 842,
      margins: { left: MARGIN_15MM, top: MARGIN_15MM, right: MARGIN_15MM, bottom: MARGIN_15MM },
    });
    expect(MARGIN_15MM).toBeCloseTo(42.52, 2);
  });

  it("leaves Android's margins to the stylesheet's @page rule", async () => {
    await onPlatform("android", async () => {
      await createPdfPrinter().printToFile(ARTIFACT.html);
    });
    expect(printToFileAsync).toHaveBeenCalledWith({ html: ARTIFACT.html, width: 595, height: 842 });
  });

  it("deletes both files when the share sheet fails", async () => {
    jest.mocked(shareAsync).mockRejectedValueOnce(new Error("sheet refused"));
    const { result } = await renderHook(() => useInvoicePdfShare());
    expect(await result.current(ARTIFACT)).toBe("failed");
    expect(deleteAsync).toHaveBeenCalledWith(PRINTED, { idempotent: true });
    expect(deleteAsync).toHaveBeenCalledWith(SHARED, { idempotent: true });
  });

  it("makes no PDF when the phone has no share sheet", async () => {
    jest.mocked(isAvailableAsync).mockResolvedValueOnce(false);
    const { result } = await renderHook(() => useInvoicePdfShare());
    expect(await result.current(ARTIFACT)).toBe("failed");
    expect(printToFileAsync).not.toHaveBeenCalled();
  });

  it("a second tap while one is being made does nothing", async () => {
    const { result } = await renderHook(() => useInvoicePdfShare());
    const first = result.current(ARTIFACT);
    expect(await result.current(ARTIFACT)).toBeNull();
    expect(await first).toBe("shared");
    expect(printToFileAsync).toHaveBeenCalledTimes(1);
  });

  it("a build without expo-print says it could not, and never loads the module", async () => {
    jest.mocked(requireOptionalNativeModule).mockReturnValueOnce(null);
    await expect(createPdfPrinter().printToFile("<p></p>")).rejects.toThrow(
      "expo-print is not in this build",
    );
    expect(printToFileAsync).not.toHaveBeenCalled();
  });
});
