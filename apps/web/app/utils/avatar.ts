import {
  PICTURE_JPEG_QUALITY,
  PICTURE_MAX_EDGE_PX,
  PICTURE_MAX_FILE_BYTES,
  pictureShrunkSize,
} from "@flump/api-contract";
import { PROFILE_PICTURE } from "@flump/copy/settings";

/**
 * Validates and scales/compresses an uploaded image file client-side.
 * Converts to a base64 Data URL for preview and persistent storage.
 */
export function processImageFile(file: File, maxSize = PICTURE_MAX_EDGE_PX): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error(PROFILE_PICTURE.notAnImage));
      return;
    }

    if (file.size > PICTURE_MAX_FILE_BYTES) {
      reject(new Error(PROFILE_PICTURE.tooLarge));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("Failed to read image file."));
        return;
      }

      // In non-DOM or test environment fallback gracefully to raw data URL
      if (
        typeof window === "undefined" ||
        typeof document === "undefined" ||
        typeof Image === "undefined"
      ) {
        return resolve(result);
      }

      const img = new Image();
      img.onerror = () => resolve(result);
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          const size = pictureShrunkSize(img.width, img.height, maxSize);
          canvas.width = size.width;
          canvas.height = size.height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            return resolve(result);
          }

          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const isPng = file.type === "image/png";
          const dataUrl = canvas.toDataURL(
            isPng ? "image/png" : "image/jpeg",
            PICTURE_JPEG_QUALITY,
          );
          resolve(dataUrl);
        } catch {
          resolve(result);
        }
      };
      img.src = result;
    };

    reader.readAsDataURL(file);
  });
}
