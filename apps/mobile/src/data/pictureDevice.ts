import { PROFILE_PICTURE } from "@flump/copy/settings";
import type { PictureDevice } from "../device/choosePicture";
import { imageManipulator } from "./deviceFiles";
import type { ExportFiles } from "./exportData";
import { preparePicture } from "./pictureFile";
import type { PictureNative } from "./pictureFile";
import { fileSize, pickImage } from "./receiptDevice";
import { createCacheDiscard } from "./receiptFiles";

function createPictureNative(discard: (uri: string) => Promise<void>): PictureNative {
  return {
    async open(uri) {
      const manipulator = imageManipulator();
      if (!manipulator) {
        throw new Error("expo-image-manipulator is not in this build");
      }
      const original = await manipulator.ImageManipulator.manipulate(uri).renderAsync();
      return {
        width: original.width,
        height: original.height,
        async draw(size, type, quality) {
          const drawn = await manipulator.ImageManipulator.manipulate(uri)
            .resize(size)
            .renderAsync();
          const saved = await drawn.saveAsync({
            base64: true,
            compress: quality,
            format: type === "image/png" ? manipulator.SaveFormat.PNG : manipulator.SaveFormat.JPEG,
          });
          drawn.release();
          return { uri: saved.uri, base64: saved.base64 ?? "" };
        },
        close: () => original.release(),
      };
    },
    sizeOf: fileSize,
    discard,
  };
}

export function createPictureDevice(
  files: Pick<ExportFiles, "cacheDirectory" | "remove">,
): PictureDevice {
  const native = createPictureNative(createCacheDiscard(files));
  return {
    async choose() {
      try {
        const result = await pickImage("photos");
        if (result.kind === "picked") {
          return await preparePicture(result.file, native);
        }
        if (result.kind === "cancelled") {
          return result;
        }
      } catch {
        return { kind: "refused", error: PROFILE_PICTURE.unreadable };
      }
      return { kind: "refused", error: PROFILE_PICTURE.unreadable };
    },
  };
}
