import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { render, screen } from "@testing-library/react-native";
import { useEffect } from "react";
import type { ComponentProps, ReactElement } from "react";
import {
  SafeAreaCornerAdaptedInsetsContext,
  SafeAreaInsetsContext,
} from "react-native-safe-area-context";
import { AppHeader } from "../components/AppHeader/AppHeader";
import { Screen } from "../components/Screen/Screen";
import { SheetModal } from "../components/SheetModal/SheetModal";
import { TabBar } from "../components/TabBar/TabBar";
import { Text } from "../components/Text/Text";
import { onPlatform } from "../testing/platformOs";
import { viewStyle } from "../testing/styles";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { SafeArea } from "./safeArea";

const INSETS = { top: 50, right: 3, bottom: 24, left: 7 };
const TABS: ComponentProps<typeof TabBar>["items"] = [
  { key: "home", label: "Home", icon: "scale" },
  { key: "more", label: "More", icon: "wallet" },
];

const draw = (page: ReactElement, insets: typeof INSETS | null = INSETS) =>
  render(
    <ThemeProvider scheme="light">
      <SafeAreaInsetsContext.Provider value={insets}>{page}</SafeAreaInsetsContext.Provider>
    </ThemeProvider>,
  );

const node = (testID: string) => screen.getByTestId(testID);
const isNative = (testID: string) => expect(node(testID).props.edges).toBeDefined();
const styleOf = (testID: string) => viewStyle(node(testID).props.style);

function Held({ onGone }: { onGone: () => void }) {
  useEffect(() => onGone, [onGone]);
  return null;
}

describe("the safe area on Android is in the first layout", () => {
  it("a header starts under the status bar", async () => {
    await onPlatform("android", () => draw(<AppHeader title="Budget" onOpenMenu={jest.fn()} />));
    expect(styleOf("header-shell")).toMatchObject({
      paddingTop: 50,
      paddingRight: 3,
      paddingBottom: 0,
      paddingLeft: 7,
    });
  });

  it("a page with no header starts under it too, and ends above the navigation bar", async () => {
    await onPlatform("android", () =>
      draw(
        <Screen testID="page">
          <Text>Body</Text>
        </Screen>,
      ),
    );
    expect(styleOf("page")).toMatchObject({
      paddingTop: 50,
      paddingRight: 3,
      paddingBottom: 24,
      paddingLeft: 7,
    });
  });

  it.each(["android", "ios"] as const)(
    "the tab bar holds the bottom inset as well as its own room (%s), so its first height is whole",
    async (os) => {
      const bar = <TabBar items={TABS} activeKey="home" onSelect={jest.fn()} />;
      await draw(bar, null);
      const own = Number(styleOf("tab-bar-frame").paddingBottom);
      await onPlatform(os, () => draw(bar));
      expect(own).toBeGreaterThan(0);
      expect(styleOf("tab-bar-frame").paddingBottom).toBe(own + 24);
    },
  );

  it("adds to the closest padding set for an edge, and leaves an edge it was not given", async () => {
    await onPlatform("android", () =>
      draw(
        <SafeArea
          testID="area"
          edges={["top", "left"]}
          style={{ padding: 1, paddingHorizontal: 10, paddingTop: 100 }}
        />,
      ),
    );
    expect(styleOf("area")).toMatchObject({
      paddingTop: 150,
      paddingRight: 10,
      paddingBottom: 1,
      paddingLeft: 17,
    });
  });

  it("a page's overlay clears the navigation bar as well as its own space", async () => {
    await onPlatform("android", () =>
      draw(
        <Screen testID="page" overlay={<Text>Saved</Text>}>
          <Text>Body</Text>
        </Screen>,
      ),
    );
    expect(styleOf("page-overlay")).toMatchObject({ paddingTop: 0, paddingBottom: 16 + 24 });
  });

  it("follows insets that change, and keeps what it holds mounted", async () => {
    const gone = jest.fn();
    const at = (insets: typeof INSETS) => (
      <SafeAreaInsetsContext.Provider value={insets}>
        <SafeArea testID="area" edges={["top", "left"]}>
          <Held onGone={gone} />
        </SafeArea>
      </SafeAreaInsetsContext.Provider>
    );
    await onPlatform("android", async () => {
      const view = await render(at(INSETS));
      await view.rerender(at({ top: 0, right: 24, bottom: 0, left: 50 }));
    });
    expect(styleOf("area")).toMatchObject({ paddingTop: 0, paddingRight: 0, paddingLeft: 50 });
    expect(gone).not.toHaveBeenCalled();
  });

  it("takes the corner-adapted insets where asked", async () => {
    await onPlatform("android", () =>
      draw(
        <SafeAreaCornerAdaptedInsetsContext.Provider
          value={{ vertical: { ...INSETS, top: 62 }, horizontal: INSETS }}
        >
          <SafeArea testID="area" edges={["top"]} cornerAdaptation="vertical" />
        </SafeAreaCornerAdaptedInsetsContext.Provider>,
      ),
    );
    expect(styleOf("area").paddingTop).toBe(62);
  });
});

describe("the platform's own safe area view", () => {
  it("stays on iOS, which applies it before the frame is shown", async () => {
    await draw(<SafeArea testID="area" edges={["top"]} />);
    isNative("area");
  });

  it("gives way on iOS where a height is read from it: its first layout event has no insets", async () => {
    await draw(<SafeArea testID="area" edges={["bottom"]} heightIsRead />);
    expect(styleOf("area").paddingBottom).toBe(24);
  });

  it("stays in an Android sheet, whose window has insets of its own", async () => {
    await onPlatform("android", () =>
      draw(
        <SheetModal visible>
          <SafeArea testID="area" edges={["bottom"]} />
        </SheetModal>,
      ),
    );
    isNative("area");
  });

  it("stays where the insets are not known", async () => {
    await onPlatform("android", () => draw(<SafeArea testID="area" edges={["top"]} />, null));
    isNative("area");
  });

  it("is used directly only by a sheet, or by the safe area itself", () => {
    const root = resolve(__dirname, "../..");
    const users: Array<string> = [];
    for (const dir of ["src", "app"]) {
      for (const file of readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })) {
        if (!file.endsWith(".tsx") || file.endsWith(".test.tsx")) {
          continue;
        }
        const source = readFileSync(join(root, dir, file), "utf8");
        const direct = /\bSafeAreaView\b[^;]*from "react-native/.test(source);
        if (direct && !/from "[^"]*\/Sheet(Modal|Window)"/.test(source)) {
          users.push(join(dir, file));
        }
      }
    }
    expect(users).toEqual(["src/device/safeArea.tsx"]);
  });
});
