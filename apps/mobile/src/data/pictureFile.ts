import {
  PICTURE_JPEG_QUALITY,
  PICTURE_MAX_DATA_URL_LENGTH,
  PICTURE_MAX_FILE_BYTES,
  pictureShrunkSize,
} from "@flump/api-contract";
import { PROFILE_PICTURE } from "@flump/copy/settings";
import type { ChosenPicture } from "../device/choosePicture";

type PictureType = "image/png" | "image/jpeg";

export interface PickedPicture {
  uri: string;
  mimeType: string | null;
  size: number | null;
}

export interface OpenedPicture {
  width: number;
  height: number;
  draw(
    size: { width: number; height: number },
    type: PictureType,
    quality: number,
  ): Promise<{ uri: string; base64: string }>;
  close(): void;
}

export interface PictureNative {
  open(uri: string): Promise<OpenedPicture>;
  sizeOf(uri: string): Promise<number | null>;
  discard(uri: string): Promise<void>;
}

const refused = (error: string): ChosenPicture => ({ kind: "refused", error });

async function draw(picked: PickedPicture, native: PictureNative): Promise<ChosenPicture> {
  if (!picked.mimeType?.startsWith("image/")) {
    return refused(PROFILE_PICTURE.notAnImage);
  }
  const bytes = picked.size ?? (await native.sizeOf(picked.uri));
  if (bytes !== null && bytes > PICTURE_MAX_FILE_BYTES) {
    return refused(PROFILE_PICTURE.tooLarge);
  }
  const picture = await native.open(picked.uri);
  try {
    const size = pictureShrunkSize(picture.width, picture.height);
    const types: ReadonlyArray<PictureType> =
      picked.mimeType === "image/png" ? ["image/png", "image/jpeg"] : ["image/jpeg"];
    for (const type of types) {
      const drawn = await picture.draw(size, type, PICTURE_JPEG_QUALITY);
      await native.discard(drawn.uri);
      const dataUrl = `data:${type};base64,${drawn.base64}`;
      if (drawn.base64 && dataUrl.length <= PICTURE_MAX_DATA_URL_LENGTH) {
        return { kind: "chosen", dataUrl };
      }
    }
    return refused(PROFILE_PICTURE.unreadable);
  } finally {
    picture.close();
  }
}

export async function preparePicture(
  picked: PickedPicture,
  native: PictureNative,
): Promise<ChosenPicture> {
  try {
    return await draw(picked, native);
  } catch {
    return refused(PROFILE_PICTURE.unreadable);
  } finally {
    await native.discard(picked.uri);
  }
}
