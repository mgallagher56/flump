import { createPictureDevice } from "./pictureDevice";

const mockLaunch = jest.fn();
const mockPermission = jest.fn();
const mockSave = jest.fn();
const mockResize = jest.fn();
let mockInBuild = true;
jest.mock("expo-file-system/legacy", () => ({ getInfoAsync: jest.fn() }));
jest.mock("./deviceFiles", () => ({
  imagePicker: () =>
    mockInBuild
      ? {
          launchImageLibraryAsync: mockLaunch,
          requestMediaLibraryPermissionsAsync: mockPermission,
          requestCameraPermissionsAsync: mockPermission,
          UIImagePickerPreferredAssetRepresentationMode: { Compatible: "compatible" },
        }
      : null,
  documentPicker: () => null,
  imageManipulator: () => ({
    SaveFormat: { PNG: "png", JPEG: "jpeg" },
    ImageManipulator: {
      manipulate: () => {
        const context = {
          resize: (size: unknown) => {
            mockResize(size);
            return context;
          },
          renderAsync: async () => ({
            width: 1024,
            height: 1024,
            saveAsync: mockSave,
            release: () => {},
          }),
        };
        return context;
      },
    },
  }),
}));

const CACHE = "file:///data/cache/";
const COPY = `${CACHE}ImagePicker/1.jpeg`;
const DRAWN = `${CACHE}ImageManipulator/2.jpg`;

const setUp = () => {
  const remove = jest.fn(async (_uri: string) => {});
  return { device: createPictureDevice({ cacheDirectory: CACHE, remove }), remove };
};

const photo = (uri: string) => ({
  canceled: false,
  assets: [{ uri, mimeType: "image/jpeg", fileSize: 2_000_000 }],
});

beforeEach(() => {
  mockInBuild = true;
  jest.clearAllMocks();
  mockSave.mockResolvedValue({ uri: DRAWN, base64: "YWJj" });
});

it("opens the photos without asking for a permission, and hands back only the small copy", async () => {
  const { device, remove } = setUp();
  mockLaunch.mockResolvedValue(photo(COPY));
  await expect(device.choose()).resolves.toEqual({
    kind: "chosen",
    dataUrl: "data:image/jpeg;base64,YWJj",
  });
  expect(mockPermission).not.toHaveBeenCalled();
  expect(mockLaunch).toHaveBeenCalledWith(
    expect.objectContaining({ mediaTypes: ["images"], exif: false }),
  );
  expect(mockResize).toHaveBeenCalledWith({ width: 512, height: 512 });
  expect(mockSave).toHaveBeenCalledWith({ base64: true, compress: 0.85, format: "jpeg" });
  expect(remove.mock.calls).toEqual([[DRAWN], [COPY]]);
});

it("never removes the person's own photo outside the cache", async () => {
  const { device, remove } = setUp();
  mockLaunch.mockResolvedValue(photo("file:///storage/DCIM/me.jpg"));
  await device.choose();
  expect(remove.mock.calls).toEqual([[DRAWN]]);
});

it("closed without a photo is cancelled", async () => {
  mockLaunch.mockResolvedValue({ canceled: true, assets: null });
  await expect(setUp().device.choose()).resolves.toEqual({ kind: "cancelled" });
});

it.each([
  ["a build without the picker", false],
  ["a picker that fails", true],
])("%s says the picture could not be processed", async (_name, inBuild) => {
  mockInBuild = inBuild;
  mockLaunch.mockRejectedValue(new Error("no"));
  await expect(setUp().device.choose()).resolves.toEqual({
    kind: "refused",
    error: "We could not process that image. Try another one.",
  });
});
