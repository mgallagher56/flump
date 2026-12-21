import { sweepPickerInbox } from "./pickerInbox";

const CONTAINER = "file:///var/mobile/Containers/Data/Application/ABC";

function setUp(cacheDirectory: string | null, names: Array<string> | Error) {
  return {
    cacheDirectory,
    list: jest.fn(async (_uri: string) => {
      if (names instanceof Error) {
        throw names;
      }
      return names;
    }),
    remove: jest.fn(async (_uri: string) => {}),
  };
}

it.each([`${CONTAINER}/Library/Caches/`, `${CONTAINER}/Library/Caches`])(
  "removes only the Inbox folder from tmp beside %s",
  async (cache) => {
    const files = setUp(cache, [
      "app.flump.mobile-Inbox",
      "ReactNativeDevBundle.js",
      "Inbox-notes",
    ]);
    await sweepPickerInbox(files);
    expect(files.list.mock.calls).toEqual([[`${CONTAINER}/tmp/`]]);
    expect(files.remove.mock.calls).toEqual([[`${CONTAINER}/tmp/app.flump.mobile-Inbox`]]);
  },
);

it.each([
  ["Android", "file:///data/user/0/app.flump.mobile/cache/"],
  ["off a phone", null],
  ["a folder below the cache", `${CONTAINER}/Library/Caches/receipts/`],
])("touches nothing on %s", async (_name, cache) => {
  const files = setUp(cache, ["app.flump.mobile-Inbox"]);
  await sweepPickerInbox(files);
  expect(files.list).not.toHaveBeenCalled();
  expect(files.remove).not.toHaveBeenCalled();
});

it("never throws when tmp cannot be read, and removes nothing", async () => {
  const files = setUp(`${CONTAINER}/Library/Caches/`, new Error("no folder"));
  await expect(sweepPickerInbox(files)).resolves.toBeUndefined();
  expect(files.remove).not.toHaveBeenCalled();
});

it("never throws when one folder will not go, and still removes the next", async () => {
  const files = setUp(`${CONTAINER}/Library/Caches/`, ["a-Inbox", "b-Inbox"]);
  files.remove.mockRejectedValueOnce(new Error("busy"));
  await expect(sweepPickerInbox(files)).resolves.toBeUndefined();
  expect(files.remove).toHaveBeenLastCalledWith(`${CONTAINER}/tmp/b-Inbox`);
});
