import {
  RECEIPT_IMAGE_MAX_EDGE_PX,
  RECEIPT_MAX_IMAGE_BYTES,
  RECEIPT_MAX_PDF_BYTES,
  RECEIPT_MIME_TYPES,
} from "@flump/api-contract";

/** Limits the file picker to the receipt types the API accepts. */
export const RECEIPT_ACCEPT = RECEIPT_MIME_TYPES.join(",");

/** The longest file name the API keeps. */
const RECEIPT_MAX_NAME_LENGTH = 255;

/**
 * JPEG qualities tried in turn until a shrunk image fits under `RECEIPT_MAX_IMAGE_BYTES`. 0.82
 * keeps printed text sharp at 2,000 px; the lower steps are for busy photos that still do not fit.
 */
const RECEIPT_JPEG_QUALITIES = [0.82, 0.7, 0.6] as const;

export const RECEIPT_HINT = "An image, or a PDF up to 4 MB. We make images smaller before saving.";
export const RECEIPT_TYPE_ERROR = "Use a PNG, JPEG, WebP or PDF file.";
export const RECEIPT_NAME_ERROR = "Use a file with a name of 255 characters or fewer.";
export const RECEIPT_PDF_SIZE_ERROR = "This PDF is larger than 4 MB. Use a smaller file.";
export const RECEIPT_IMAGE_READ_ERROR = "We could not open this image. Try another file.";
export const RECEIPT_IMAGE_SIZE_ERROR =
  "We could not make this image small enough. Try another file.";

/** An opened image, the right way up (its orientation tag applied). */
export interface OpenedReceiptImage {
  width: number;
  height: number;
  /** The image drawn at this size as a JPEG, with no metadata; null when the browser cannot. */
  toJpeg(width: number, height: number, quality: number): Promise<Blob | null>;
  close(): void;
}

/** Opens an image file for shrinking. Throws when the file is not an image the browser reads. */
export type ReceiptImageReader = (file: Blob) => Promise<OpenedReceiptImage>;

/** The file to upload, or why it cannot be (`kind` tells them apart). */
export type PreparedReceipt = { kind: "ready"; file: File } | { kind: "refused"; error: string };

/**
 * The size to draw an image at: its long edge at most `RECEIPT_IMAGE_MAX_EDGE_PX`, the shape
 * kept, never enlarged, and never below 1 px.
 */
export const shrunkSize = (width: number, height: number) => {
  const scale = Math.min(1, RECEIPT_IMAGE_MAX_EDGE_PX / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

/** The file name with a `.jpg` ending in place of its own. */
export const jpegName = (name: string): string => {
  const stem = name.replace(/\.[^./\\]*$/, "");
  return `${stem || "receipt"}.jpg`;
};

/**
 * Gets a chosen file ready to upload. A PDF goes as it is, within `RECEIPT_MAX_PDF_BYTES`. An
 * image is always drawn again as a JPEG, the right way up, its long edge at most 2,000 px: that
 * keeps it under `RECEIPT_MAX_IMAGE_BYTES` and drops its metadata (such as where a photo was
 * taken). The backend checks the same limits again.
 */
export async function prepareReceiptFile(
  file: File,
  openImage: ReceiptImageReader = openReceiptImage,
): Promise<PreparedReceipt> {
  if (!(RECEIPT_MIME_TYPES as ReadonlyArray<string>).includes(file.type)) {
    return { kind: "refused", error: RECEIPT_TYPE_ERROR };
  }
  if (file.name.length === 0 || file.name.length > RECEIPT_MAX_NAME_LENGTH) {
    return { kind: "refused", error: RECEIPT_NAME_ERROR };
  }
  if (file.type === "application/pdf") {
    return file.size <= RECEIPT_MAX_PDF_BYTES
      ? { kind: "ready", file }
      : { kind: "refused", error: RECEIPT_PDF_SIZE_ERROR };
  }

  let image: OpenedReceiptImage;
  try {
    image = await openImage(file);
  } catch {
    return { kind: "refused", error: RECEIPT_IMAGE_READ_ERROR };
  }
  try {
    const size = shrunkSize(image.width, image.height);
    for (const quality of RECEIPT_JPEG_QUALITIES) {
      const jpeg = await image.toJpeg(size.width, size.height, quality);
      if (!jpeg) {
        return { kind: "refused", error: RECEIPT_IMAGE_READ_ERROR };
      }
      if (jpeg.size <= RECEIPT_MAX_IMAGE_BYTES) {
        return {
          kind: "ready",
          file: new File([jpeg], jpegName(file.name), { type: "image/jpeg" }),
        };
      }
    }
    return { kind: "refused", error: RECEIPT_IMAGE_SIZE_ERROR };
  } catch {
    return { kind: "refused", error: RECEIPT_IMAGE_READ_ERROR };
  } finally {
    image.close();
  }
}

/** A canvas of this size, off screen where the browser allows. */
const canvasOf = (width: number, height: number) => {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(width, height);
    return {
      context: canvas.getContext("2d"),
      toJpeg: (quality: number): Promise<Blob | null> =>
        canvas.convertToBlob({ type: "image/jpeg", quality }),
    };
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return {
    context: canvas.getContext("2d"),
    toJpeg: (quality: number) =>
      new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, "image/jpeg", quality);
      }),
  };
};

/**
 * The browser's reader: `createImageBitmap` applies the photo's orientation tag
 * (`imageOrientation: "from-image"`), so a phone photo is drawn the right way up.
 */
export const openReceiptImage: ReceiptImageReader = async (file) => {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  return {
    width: bitmap.width,
    height: bitmap.height,
    async toJpeg(width, height, quality) {
      const { context, toJpeg } = canvasOf(width, height);
      if (!context) {
        return null;
      }
      // JPEG has no transparency: paint the page colour first, so a clear PNG is not black.
      context.fillStyle = "white";
      context.fillRect(0, 0, width, height);
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, width, height);
      return toJpeg(quality);
    },
    close: () => bitmap.close(),
  };
};
