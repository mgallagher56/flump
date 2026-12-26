import { HELP_ARTICLES } from "@flump/copy/help/articles";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps, ReactNode } from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { searchPlaces } from "../../navigation/searchPlaces";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Search } from "./Search";

const noop = () => {};

async function show(props: Partial<ComponentProps<typeof Search>> = {}, textScale = 1) {
  await render(
    <Search
      places={searchPlaces({ features: null, enabledPages: null, household: false })}
      recent={[]}
      articles={HELP_ARTICLES}
      showGuides
      onOpenPlace={noop}
      onOpenArticle={noop}
      onOpenGuide={noop}
      onOpenTopic={noop}
      onClose={noop}
      {...props}
    />,
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <ThemeProvider textScale={textScale}>{children}</ThemeProvider>
      ),
    },
  );
  return (words: string) => fireEvent.changeText(screen.getByTestId("search-field"), words);
}

describe("Search", () => {
  it("opens with the keyboard ready to type", async () => {
    await show();
    expect(screen.getByTestId("search-field")).toHaveProp("autoFocus", true);
  });

  it("starts with a few answers, and no recent pages where there are none", async () => {
    await show();
    expect(screen.getByRole("header", { name: "Help to start with" })).toBeOnTheScreen();
    expect(screen.queryByRole("header", { name: "Recent pages" })).toBeNull();
  });

  it.each([
    [1.2, 160],
    [3, "100%"],
  ])(
    "gives the box its own line only at large text (%s times the size)",
    async (textScale, room) => {
      await show({}, textScale);
      const style = StyleSheet.flatten(screen.getByTestId("search-field-room").props.style);
      expect(style).toEqual({ flexGrow: 1, width: room, flexDirection: "row" });
    },
  );

  it("groups what it finds, and leaves the money guides out where they do not apply", async () => {
    const type = await show();
    await type("pension");
    expect(screen.getByRole("header", { name: "Go to" })).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Money guides" })).toBeOnTheScreen();
    await screen.unmount();
    const typeAbroad = await show({ showGuides: false });
    await typeAbroad("pension");
    expect(screen.queryByRole("header", { name: "Money guides" })).toBeNull();
  });

  it("says how many it found once the person stops typing", async () => {
    jest.useFakeTimers();
    const say = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(noop);
    const type = await show();
    await type("qqq");
    await type("qqqq");
    expect(say).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1000));
    expect(say.mock.calls).toEqual([["Nothing found"]]);
    await type("zzzz");
    await act(async () => jest.advanceTimersByTime(800));
    await type("zzzzz");
    await act(async () => jest.advanceTimersByTime(800));
    expect(say).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(200));
    expect(say.mock.calls).toEqual([["Nothing found"], ["Nothing found"]]);
    jest.useRealTimers();
  });

  it.each(["a", "in", "how do i "])(
    "says nothing is missing for “%s”, which has no word yet",
    async (words) => {
      const type = await show();
      await type(words);
      expect(screen.queryByTestId("search-nothing")).toBeNull();
      expect(screen.getByRole("header", { name: "Help to start with" })).toBeOnTheScreen();
    },
  );

  it("opens a money guide, and closes from Cancel", async () => {
    const onOpenGuide = jest.fn();
    const onClose = jest.fn();
    const type = await show({ onOpenGuide, onClose });
    await type("payslip");
    await fireEvent.press(screen.getByTestId("search-guide-reading-your-payslip"));
    expect(onOpenGuide).toHaveBeenCalledWith("reading-your-payslip");
    await fireEvent.press(screen.getByTestId("search-cancel"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not offer a message where none can be sent", async () => {
    const type = await show();
    await type("qqqq");
    expect(screen.queryByTestId("search-tell-us")).toBeNull();
  });
});
