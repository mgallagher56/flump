import { Platform, Share } from "react-native";
import { shareLink } from "./shareLink";

const LINK = {
  title: "Lisbon",
  text: "Our shared costs for Lisbon",
  url: "https://app.test/split/x",
};

describe("shareLink", () => {
  afterEach(() => jest.restoreAllMocks());

  it("on Android the link goes in the message, as its share sheet drops a separate one", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const share = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: "sharedAction", activityType: undefined });
    await shareLink(LINK);
    expect(share).toHaveBeenCalledWith({
      title: "Lisbon",
      message: "Our shared costs for Lisbon\nhttps://app.test/split/x",
    });
  });

  it("on iOS the link goes beside the message, once", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const share = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: "dismissedAction", activityType: undefined });
    await shareLink(LINK);
    expect(share).toHaveBeenCalledWith({
      message: "Our shared costs for Lisbon",
      url: "https://app.test/split/x",
    });
  });

  it("a phone with nothing to share to changes nothing", async () => {
    jest.spyOn(Share, "share").mockRejectedValue(new Error("no app"));
    await expect(shareLink(LINK)).resolves.toBeUndefined();
  });
});
