import { RECEIPT } from "@flump/copy/selfAssessment";
import { fakeApi } from "./fakeApi";
import { createReceiptDevice } from "./receiptDevice";

const mockGetDocument = jest.fn();
jest.mock("expo-file-system/legacy", () => ({ getInfoAsync: jest.fn() }));
jest.mock("./deviceFiles", () => ({
  documentPicker: () => ({ getDocumentAsync: mockGetDocument }),
  imagePicker: () => null,
  imageManipulator: () => null,
}));

const CONTAINER = "file:///var/mobile/Containers/Data/Application/ABC";
const CACHE = `${CONTAINER}/Library/Caches/`;
const INBOX = `${CONTAINER}/tmp/app.flump.mobile-Inbox`;
const COPY = `${CACHE}DocumentPicker/1.pdf`;

function setUp() {
  const remove = jest.fn(async (_uri: string) => {});
  const list = jest.fn(async (_uri: string) => ["app.flump.mobile-Inbox"]);
  const device = createReceiptDevice({
    uploadApi: fakeApi({}).client,
    apiBaseUrl: "https://api.test.invalid",
    session: { getAccessToken: () => null, refresh: async () => "ended" },
    clientHeader: "mobile/1.0.0 (ios)",
    files: {
      cacheDirectory: CACHE,
      list,
      remove,
      makeDirectory: async () => {},
      download: async () => ({ status: 200, headers: {} }),
    },
    share: { isAvailable: async () => true, share: async () => {} },
  });
  return { device, remove, list };
}

it("removes iOS's own copy of a picked file, and keeps the cache copy the upload reads", async () => {
  const { device, remove } = setUp();
  mockGetDocument.mockImplementation(async () => {
    // The picker copies the file out of the Inbox before it answers, so nothing goes before then.
    expect(remove).not.toHaveBeenCalled();
    return {
      canceled: false,
      assets: [{ uri: COPY, name: "bill.pdf", mimeType: "application/pdf", size: 12 }],
    };
  });
  await expect(device.pick("files")).resolves.toMatchObject({
    kind: "picked",
    file: { uri: COPY, name: "bill.pdf" },
  });
  expect(remove.mock.calls).toEqual([[INBOX]]);
});

it("removes it as well when the picker fails after iOS made the copy", async () => {
  const { device, remove } = setUp();
  mockGetDocument.mockRejectedValue(new Error("copy failed"));
  await expect(device.pick("files")).resolves.toEqual({
    kind: "refused",
    error: RECEIPT.imageReadError,
  });
  expect(remove.mock.calls).toEqual([[INBOX]]);
});

it("leaves tmp alone for a photo, which never goes through the Inbox", async () => {
  const { device, list, remove } = setUp();
  await device.pick("photos");
  expect(list).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});
