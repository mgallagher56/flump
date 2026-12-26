import { render, screen, userEvent } from "@testing-library/react-native";
import { Platform, Share } from "react-native";
import { Pressable } from "../components/Pressable/Pressable";
import { Text } from "../components/Text/Text";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { shareWords, whileShareSheetIsOpen } from "./shareSheet";

type ShareAnswer = Awaited<ReturnType<typeof Share.share>>;

const CLOSED: ShareAnswer = { action: "dismissedAction", activityType: undefined };

const page = async () => {
  const onPress = jest.fn();
  const onPressIn = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <Pressable onPress={onPress} onPressIn={onPressIn}>
        <Text>Cancel link</Text>
      </Pressable>
    </ThemeProvider>,
  );
  const user = userEvent.setup();
  return { onPress, onPressIn, press: () => user.press(screen.getByText("Cancel link")) };
};

const openSheet = () => {
  const sheet = Promise.withResolvers<ShareAnswer>();
  jest.spyOn(Share, "share").mockReturnValue(sheet.promise);
  const shared = shareWords({ message: "a link" });
  return { shared, ...sheet };
};

describe("the share sheet over a page", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.replaceProperty(Platform, "OS", "ios");
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("takes the touch that closes it, and the page takes the next one", async () => {
    const { onPress, onPressIn, press } = await page();
    const { shared, resolve } = openSheet();
    await press();
    await press();
    expect(onPress).not.toHaveBeenCalled();
    expect(onPressIn).not.toHaveBeenCalled();
    resolve(CLOSED);
    await expect(shared).resolves.toBe(CLOSED);
    await press();
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("drops a press that began under it, though it has closed by the time the finger lifts", async () => {
    const { onPress } = await page();
    const { shared, resolve } = openSheet();
    const user = userEvent.setup();
    setTimeout(() => resolve(CLOSED), 50);
    await user.longPress(screen.getByText("Cancel link"), { duration: 200 });
    await expect(shared).resolves.toBe(CLOSED);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("still takes that touch after a double tap on the button that opened it", async () => {
    const { onPress, press } = await page();
    const { shared, resolve } = openSheet();
    await press();
    jest.advanceTimersByTime(3000);
    await press();
    expect(onPress).not.toHaveBeenCalled();
    resolve(CLOSED);
    await shared;
  });

  it("gives the page back when a phone never says that the sheet closed", async () => {
    const { onPress, press } = await page();
    const { shared, resolve } = openSheet();
    jest.advanceTimersByTime(1000);
    await press();
    jest.advanceTimersByTime(1000);
    await press();
    expect(onPress).toHaveBeenCalledTimes(1);
    resolve(CLOSED);
    await shared;
  });

  it("gives the page back when sharing fails", async () => {
    const { onPress, press } = await page();
    await expect(whileShareSheetIsOpen(() => Promise.reject(new Error("no app")))).rejects.toThrow(
      "no app",
    );
    await press();
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("holds nothing back on Android, where the sheet takes its own touches", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const { onPress, press } = await page();
    const { shared, resolve } = openSheet();
    await press();
    expect(onPress).toHaveBeenCalledTimes(1);
    resolve(CLOSED);
    await shared;
  });
});
