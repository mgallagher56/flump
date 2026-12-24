import { RECEIPT } from "@flump/copy/selfAssessment";
/**
 * The real pickers and image shrinking behind a tax record's receipt (`receiptFiles.ts`):
 * expo-image-picker (camera and photo library), expo-document-picker (the phone's files),
 * expo-image-manipulator (drawing an image again as a JPEG) and expo-file-system (file sizes).
 * Only `src/data` may import these modules (no-restricted-imports in .oxlintrc.json). Each native
 * module is required only once it is known to be in the build (`deviceFiles.ts`), so a development
 * build from before receipts says it cannot open the file instead of failing to start. `receiptFiles.test.ts` drives
 * the rules with stand-ins.
 */
import { getInfoAsync } from "expo-file-system/legacy";
import type * as ImagePicker from "expo-image-picker";
import type { ApiClient } from "./apiClient";
import { documentPicker, imageManipulator, imagePicker } from "./deviceFiles";
import type { ExportFiles, ShareSheet } from "./exportData";
import { sweepPickerInbox } from "./pickerInbox";
import {
  createCacheDiscard,
  createReceiptDownload,
  discardReceiptFiles,
  prepareReceipt,
  RECEIPT_PICKER_TYPES,
  shareReceipt,
} from "./receiptFiles";
import type {
  PickResult,
  ReceiptDevice,
  ReceiptDownloadDeps,
  ReceiptNative,
  ReceiptPicker,
  ReceiptSource,
} from "./receiptFiles";

type PickerFiles = Pick<ExportFiles, "cacheDirectory" | "list" | "remove">;

const NOT_IN_BUILD: PickResult = { kind: "refused", error: RECEIPT.imageReadError };

export async function pickImage(source: "camera" | "photos"): Promise<PickResult> {
  const picker = imagePicker();
  if (!picker) {
    return NOT_IN_BUILD;
  }
  if (source === "camera") {
    const permission = await picker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      return { kind: "refused", error: RECEIPT.cameraDenied };
    }
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    // iPhone photos are HEIC: "compatible" hands over a JPEG the receipt rules take.
    preferredAssetRepresentationMode:
      picker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    exif: false,
    quality: 1,
  };
  const result =
    source === "camera"
      ? await picker.launchCameraAsync(options)
      : await picker.launchImageLibraryAsync(options);
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) {
    return { kind: "cancelled" };
  }
  return {
    kind: "picked",
    file: {
      uri: asset.uri,
      name: asset.fileName ?? null,
      mimeType: asset.mimeType ?? "image/jpeg",
      size: asset.fileSize ?? null,
      source,
    },
  };
}

export async function fileSize(uri: string): Promise<number | null> {
  try {
    const info = await getInfoAsync(uri);
    return info.exists ? info.size : null;
  } catch {
    return null;
  }
}

async function pickFile(): Promise<PickResult> {
  const picker = documentPicker();
  if (!picker) {
    return NOT_IN_BUILD;
  }
  // Copied into the cache folder, so the manipulator and the upload can read it.
  const result = await picker.getDocumentAsync({
    type: [...RECEIPT_PICKER_TYPES],
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) {
    return { kind: "cancelled" };
  }
  return {
    kind: "picked",
    file: {
      uri: asset.uri,
      name: asset.name,
      mimeType: asset.mimeType ?? null,
      size: asset.size ?? null,
      source: "files",
    },
  };
}

/** The pickers; iOS's own copy of a file from Files goes as soon as the picker is done with it. */
function createReceiptPicker(files: PickerFiles): ReceiptPicker {
  return async (source: ReceiptSource) => {
    try {
      return source === "files" ? await pickFile() : await pickImage(source);
    } catch {
      return { kind: "refused", error: RECEIPT.imageReadError };
    } finally {
      if (source === "files") {
        await sweepPickerInbox(files);
      }
    }
  };
}

/**
 * expo-image-manipulator draws the image the right way up (its orientation tag applied) and saves
 * a new JPEG with no metadata, so a photo's location does not travel with it.
 */
function createReceiptNative(discard: (uri: string) => Promise<void>): ReceiptNative {
  return {
    async openImage(uri) {
      const manipulator = imageManipulator();
      if (!manipulator) {
        throw new Error("expo-image-manipulator is not in this build");
      }
      const original = await manipulator.ImageManipulator.manipulate(uri).renderAsync();
      return {
        width: original.width,
        height: original.height,
        async toJpeg(width, height, quality) {
          const drawn = await manipulator.ImageManipulator.manipulate(uri)
            .resize({ width, height })
            .renderAsync();
          const saved = await drawn.saveAsync({
            compress: quality,
            format: manipulator.SaveFormat.JPEG,
          });
          drawn.release();
          return { uri: saved.uri };
        },
        close: () => original.release(),
      };
    },
    sizeOf: fileSize,
    discard,
  };
}

/** The receipt's phone side, built once with the app session (`authDeps.ts`). */
export function createReceiptDevice(deps: {
  uploadApi: ApiClient;
  apiBaseUrl: string;
  session: ReceiptDownloadDeps["session"];
  clientHeader: string;
  files: ReceiptDownloadDeps["files"] & PickerFiles;
  share: ShareSheet;
}): ReceiptDevice {
  // Only ever inside the cache folder: the pickers' copies and the manipulator's JPEGs live there.
  const discard = createCacheDiscard(deps.files);
  const native = createReceiptNative(discard);
  const viewer = createReceiptDownload({
    apiBaseUrl: deps.apiBaseUrl,
    session: deps.session,
    files: deps.files,
    clientHeader: deps.clientHeader,
  });
  return {
    uploadApi: deps.uploadApi,
    // React Native's fetch reads a local file:// URI as a Blob; nothing leaves the phone here.
    bytesOf: async (uri) => (await fetch(uri)).blob(),
    pick: createReceiptPicker(deps.files),
    prepare: (picked) => prepareReceipt(picked, native),
    download: viewer.download,
    discard: viewer.discard,
    discardChosen: (file) => discardReceiptFiles(file, discard),
    open: (uri, mimeType) => shareReceipt(deps.share, uri, mimeType),
  };
}
