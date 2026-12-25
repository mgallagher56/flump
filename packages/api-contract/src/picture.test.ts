import { describe, expect, it } from "vite-plus/test";
import { PICTURE_MAX_DATA_URL_LENGTH, pictureShrunkSize } from "./domains/profile.js";
import { UpdateProfileRequest } from "./domains/update-profile.js";

const picture = (length: number) => "data:image/jpeg;base64,".padEnd(length, "a");

const takes = (avatarUrl: string) => UpdateProfileRequest.safeParse({ avatarUrl }).success;

describe("pictureShrunkSize", () => {
  it.each([
    // 1,200 into 512: 900 x 512 / 1,200 = 384.
    [1200, 900, { width: 512, height: 384 }],
    [900, 1200, { width: 384, height: 512 }],
    [513, 513, { width: 512, height: 512 }],
    [512, 512, { width: 512, height: 512 }],
    [200, 100, { width: 200, height: 100 }],
    // 1 x 512 / 5,000 = 0.1, held at 1.
    [5000, 1, { width: 512, height: 1 }],
  ])("%i x %i", (width, height, size) => {
    expect(pictureShrunkSize(width, height)).toEqual(size);
  });
});

describe("the picture a profile takes", () => {
  it("is a data URL of at most 262,208 characters", () => {
    expect(PICTURE_MAX_DATA_URL_LENGTH).toBe(262_208);
    expect(takes(picture(262_208))).toBe(true);
    expect(takes(picture(262_209))).toBe(false);
  });
});
