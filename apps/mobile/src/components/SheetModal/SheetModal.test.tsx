import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from "@testing-library/react-native";
import { useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { Platform, StatusBar, View } from "react-native";
import { callProp, propHandler } from "../../testing/hostTree";
import { onPlatform } from "../../testing/platformOs";
import { pageLayoutFor, PageLayoutContext, usePageLayout } from "../../theme/pageColumn";
import { ThemeProvider, useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DateField } from "../DateField/DateField";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput } from "../PercentInput/PercentInput";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { TickBox } from "../TickBox/TickBox";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { closeOpenSheets } from "./openSheets";
import { SheetModal } from "./SheetModal";
import type { SheetModalProps } from "./SheetModal";
import { sheetModalStates } from "./SheetModal.states";
import { createStyles } from "./SheetModal.styles";
import { SwitcherCoverContext } from "./switcherCover";

const COVER = <View testID="app-switcher-cover" />;

async function sheet(cover: ReactElement | null, visible = true) {
  await render(
    <ThemeProvider scheme="light">
      <SwitcherCoverContext.Provider value={cover}>
        <SheetModal visible={visible} presentationStyle="pageSheet" testID="probe-sheet">
          <Text testID="sheet-figure">£52,100</Text>
        </SheetModal>
      </SwitcherCoverContext.Provider>
    </ThemeProvider>,
  );
}

/** Says whether what it is drawn in is laid out wide. */
function WideProbe() {
  return <Text testID="wide-probe">{String(usePageLayout().wide)}</Text>;
}

const modal = () => screen.getByTestId("probe-sheet");
const pull = () => act(() => callProp(modal(), "onRequestClose"));
const NAME = { accessibilityLabel: "Field", testID: "field" };
const type = (testID = "field") =>
  act(async () => fireEvent.changeText(screen.getByTestId(testID), "12"));
const press = (testID = "field") => act(async () => fireEvent.press(screen.getByTestId(testID)));

const after = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

/** What a link closed, and the page it opened. */
const closed = jest.fn<undefined, [string]>();
const opened = jest.fn();
const link = () => act(async () => void closeOpenSheets().then(opened));

/** A form with something typed in it, or with no way to close it: what forms pass as they save. */
const staying = (visible: boolean, onRequestClose?: () => void) => (
  <ThemeProvider scheme="light">
    <SheetModal visible={visible} testID="probe-sheet" onRequestClose={onRequestClose}>
      <Switch label="Essential" value={false} onValueChange={jest.fn()} testID="switch" />
    </SheetModal>
  </ThemeProvider>
);

/** A page's form with a list opened from it, as Budget's category list. */
function Page({ onClosed }: { onClosed: (name: string) => void }) {
  const [form, setForm] = useState(true);
  const [list, setList] = useState(false);
  return (
    <ThemeProvider scheme="light">
      <SheetModal
        visible={form}
        testID="probe-sheet"
        onRequestClose={() => onClosed("stepped back")}
        onLinkClose={() => {
          setForm(false);
          onClosed("form");
        }}
      >
        <Button label="Open list" onPress={() => setList(true)} testID="open-list" />
        <SheetModal
          visible={list}
          testID="list-sheet"
          onRequestClose={() => {
            onClosed("list");
            setList(false);
          }}
        >
          <Text>List</Text>
        </SheetModal>
      </SheetModal>
    </ThemeProvider>
  );
}

const asked = () => screen.queryByText("Discard your changes?") !== null;

describe("SheetModal", () => {
  it("lays out what it holds as one column, even over a wide page (tablet plan, piece 3)", async () => {
    await render(
      <ThemeProvider scheme="light">
        <PageLayoutContext.Provider value={pageLayoutFor("wide", 1376, 88)}>
          <WideProbe />
          <SheetModal visible presentationStyle="pageSheet" testID="probe-sheet">
            <WideProbe />
          </SheetModal>
        </PageLayoutContext.Provider>
      </ThemeProvider>,
    );
    const [page, sheetContent] = screen.getAllByTestId("wide-probe");
    expect(page?.props.children).toBe("true");
    expect(sheetContent?.props.children).toBe("false");
  });

  describe("a link or a reminder opens another page", () => {
    beforeEach(() => {
      jest.useFakeTimers();
      closed.mockClear();
      opened.mockClear();
    });
    // iOS counts a sheet as up until it has slid away, those of the tests before included.
    beforeAll(closeOpenSheets);
    afterEach(async () => {
      await cleanup();
      jest.runAllTimers();
      jest.useRealTimers();
    });

    it("closes the top sheet, then the one under it, and only then goes on (iOS)", async () => {
      await render(<Page onClosed={closed} />);
      await press("open-list");
      const listGone = propHandler(screen.getByTestId("list-sheet"), "onDismiss");
      const formGone = propHandler(modal(), "onDismiss");
      await link();
      expect(closed.mock.calls).toEqual([["list"]]);
      await act(async () => listGone());
      expect(closed.mock.calls).toEqual([["list"], ["form"]]);
      expect(opened).not.toHaveBeenCalled();
      await act(async () => formGone());
      await after(0);
      expect(opened).toHaveBeenCalledTimes(1);
    });

    it("goes on after a second each, should iOS never say a sheet has gone", async () => {
      await render(<Page onClosed={closed} />);
      await press("open-list");
      await link();
      await after(1000);
      expect(closed.mock.calls).toEqual([["list"], ["form"]]);
      expect(opened).not.toHaveBeenCalled();
      await after(1000);
      expect(opened).toHaveBeenCalledTimes(1);
    });

    it("on Android waits only until they are hidden", async () => {
      await onPlatform("android", async () => {
        await render(<Page onClosed={closed} />);
        await press("open-list");
        await link();
        await after(0);
        expect(closed.mock.calls).toEqual([["list"], ["form"]]);
        expect(opened).toHaveBeenCalledTimes(1);
      });
    });

    it.each([
      ["something typed or chosen in it", () => closed("form")],
      ["a save on its way", undefined],
    ])("waits for a sheet with %s until the person is done with it", async (_name, close) => {
      const view = await render(staying(true, close));
      await press("switch");
      await link();
      await after(5000);
      expect(closed).not.toHaveBeenCalled();
      expect(opened).not.toHaveBeenCalled();
      const gone = propHandler(modal(), "onDismiss");
      await view.rerender(staying(false, close));
      expect(opened).not.toHaveBeenCalled();
      await act(async () => gone());
      await after(0);
      expect(opened.mock.calls).toEqual([[true]]);
    });

    it("opens only the last of two links that waited", async () => {
      const view = await render(staying(true));
      await link();
      await link();
      await view.unmount();
      await after(1000);
      expect(opened.mock.calls).toEqual([[false], [true]]);
    });

    it("waits for a sheet the person had just closed, still on its way down", async () => {
      const view = await render(staying(true));
      await view.rerender(staying(false));
      await link();
      expect(opened).not.toHaveBeenCalled();
      await after(1000);
      expect(opened).toHaveBeenCalledTimes(1);
    });
  });

  describe("pulled down (iOS)", () => {
    const closes = jest.fn();
    const form = (visible = true) => (
      <ThemeProvider scheme="light">
        <SheetModal visible={visible} onRequestClose={closes} testID="probe-sheet">
          <Switch label="Essential" value={false} onValueChange={jest.fn()} testID="switch" />
          <SheetModal visible={visible} onRequestClose={jest.fn()} testID="inner-sheet">
            <Switch label="Chosen" value={false} onValueChange={jest.fn()} testID="inner" />
          </SheetModal>
        </SheetModal>
      </ThemeProvider>
    );
    beforeEach(() => closes.mockClear());

    it("closes by the platform's own swipe while nothing in it has changed", async () => {
      await render(form());
      expect(modal()).toHaveProp("allowSwipeDismissal", true);
      await pull();
      expect(closes).toHaveBeenCalledTimes(1);
    });

    it.each(["switch", "inner"])(
      "stays once something is changed in it (%s), and starts clean the next time",
      async (control) => {
        const view = await render(form());
        await act(async () => fireEvent.press(screen.getByTestId(control)));
        expect(modal()).toHaveProp("allowSwipeDismissal", false);
        expect(modal().props.onRequestClose).toBeUndefined();
        await view.rerender(form(false));
        await view.rerender(form());
        expect(modal()).toHaveProp("allowSwipeDismissal", true);
      },
    );

    const none = jest.fn();
    it.each([
      ["text", <TextField key="f" value="" onChangeText={none} {...NAME} />, type],
      ["money", <CurrencyInput key="f" value={null} onValueChange={none} {...NAME} />, type],
      ["percent", <PercentInput key="f" value={null} onValueChange={none} {...NAME} />, type],
      ["number", <WholeNumberInput key="f" value={null} onValueChange={none} {...NAME} />, type],
      [
        "date",
        <DateField key="f" label="Date" value="" onValueChange={none} testID="field" />,
        () => type("field-day"),
      ],
      [
        "tick box",
        <TickBox key="f" label="Tick" checked={false} onChange={none} testID="field" />,
        press,
      ],
      [
        "options",
        <OptionList
          key="f"
          label="Choose"
          options={[
            { value: "a", label: "A" },
            { value: "b", label: "B" },
          ]}
          value="a"
          onChange={none}
          testID="field"
        />,
        () => press("field-b"),
      ],
    ])("a change to a %s field holds the sheet", async (_name, field, change) => {
      await render(
        <ThemeProvider scheme="light">
          <SheetModal visible onRequestClose={closes} testID="probe-sheet">
            {field}
          </SheetModal>
        </ThemeProvider>,
      );
      expect(modal()).toHaveProp("allowSwipeDismissal", true);
      await change();
      expect(modal()).toHaveProp("allowSwipeDismissal", false);
    });

    it("a sheet that cannot be closed now (saving) does not swipe away", async () => {
      await sheet(null);
      expect(modal()).toHaveProp("allowSwipeDismissal", false);
    });
  });

  describe("Back on Android", () => {
    const closes = jest.fn();
    const step = jest.fn();
    const form = (props: Partial<SheetModalProps> = {}) => (
      <ThemeProvider scheme="light">
        <SheetModal visible onRequestClose={closes} testID="probe-sheet" {...props}>
          <Switch label="Essential" value={false} onValueChange={jest.fn()} testID="switch" />
          <Button label="Cancel" onPress={closes} testID="cancel" />
        </SheetModal>
      </ThemeProvider>
    );
    let os: ReturnType<typeof jest.replaceProperty>;
    beforeEach(() => {
      closes.mockClear();
      step.mockClear();
      os = jest.replaceProperty(Platform, "OS", "android");
    });
    afterEach(() => os.restore());

    it("closes an untouched form at once", async () => {
      await render(form());
      await pull();
      expect(closes).toHaveBeenCalledTimes(1);
      expect(asked()).toBe(false);
    });

    it("asks before a changed form closes, and Keep editing leaves it open", async () => {
      await render(form());
      await press("switch");
      await pull();
      expect(closes).not.toHaveBeenCalled();
      expect(asked()).toBe(true);
      await press("confirm-dialog-cancel");
      expect(asked()).toBe(false);
      expect(closes).not.toHaveBeenCalled();
      await pull();
      await press("confirm-dialog-confirm");
      expect(closes).toHaveBeenCalledTimes(1);
    });

    it("closes at once after a change in a sheet that saves as you go", async () => {
      await render(form({ savesAsYouGo: true }));
      await press("switch");
      await pull();
      expect(closes).toHaveBeenCalledTimes(1);
      expect(asked()).toBe(false);
    });

    it("a second Back, on the question, keeps the form", async () => {
      await render(form());
      await press("switch");
      await pull();
      await act(() => callProp(screen.getByTestId("confirm-dialog"), "onRequestClose"));
      expect(asked()).toBe(false);
      expect(closes).not.toHaveBeenCalled();
    });

    it("the form's own Cancel closes it with no question", async () => {
      await render(form());
      await press("switch");
      await press("cancel");
      expect(closes).toHaveBeenCalledTimes(1);
      expect(asked()).toBe(false);
    });

    it("goes back from an untouched step of a changed form with no question", async () => {
      const view = await render(form());
      await press("switch");
      await view.rerender(form({ onStepBack: step }));
      await pull();
      expect(asked()).toBe(false);
      expect(step).toHaveBeenCalledTimes(1);
      expect(closes).not.toHaveBeenCalled();
    });

    it("asks before a changed step goes back, and Discard goes back without closing", async () => {
      await render(form({ onStepBack: step }));
      await press("switch");
      await pull();
      expect(step).not.toHaveBeenCalled();
      await press("confirm-dialog-confirm");
      expect(step).toHaveBeenCalledTimes(1);
      expect(closes).not.toHaveBeenCalled();
    });

    it("a step left behind takes its changes with it: the untouched form closes at once", async () => {
      const view = await render(form({ onStepBack: step }));
      await press("switch");
      await view.rerender(form());
      await pull();
      expect(asked()).toBe(false);
      expect(closes).toHaveBeenCalledTimes(1);
    });

    it("a change made in the form still counts after a changed step is left", async () => {
      const view = await render(form());
      await press("switch");
      await view.rerender(form({ onStepBack: step }));
      await press("switch");
      await view.rerender(form());
      await pull();
      expect(asked()).toBe(true);
      expect(closes).not.toHaveBeenCalled();
    });

    it.each([
      ["the form is sent", { onRequestClose: undefined }],
      ["another form takes its place", { form: "second" }],
    ])("the question goes when %s, and does not come back", async (_name, next) => {
      const view = await render(form({ form: "first" }));
      await press("switch");
      await pull();
      expect(asked()).toBe(true);
      await view.rerender(form({ form: "first", ...next }));
      expect(asked()).toBe(false);
      await view.rerender(form({ form: "first" }));
      expect(asked()).toBe(false);
    });

    it("another form in its place starts clean", async () => {
      const view = await render(form({ form: "first" }));
      await press("switch");
      await view.rerender(form({ form: "second" }));
      await pull();
      expect(closes).toHaveBeenCalledTimes(1);
    });

    it("asks nothing the next time it opens, until it is changed again", async () => {
      const view = await render(form());
      await press("switch");
      await press("switch");
      await pull();
      await view.rerender(form({ visible: false }));
      await view.rerender(form());
      expect(asked()).toBe(false);
      await pull();
      expect(closes).toHaveBeenCalledTimes(1);
    });
  });

  it("with the app switcher cover on (SessionGate provides it on iOS only), draws the cover inside the sheet, over its page", async () => {
    await sheet(COVER);
    const modal = screen.getByTestId("probe-sheet");
    expect(within(modal).getByTestId("app-switcher-cover")).toBeOnTheScreen();
    // The last child, so it is drawn over the page the sheet shows.
    expect(modal.children.at(-1)).toBe(screen.getByTestId("sheet-switcher-cover"));
  });

  it("with the cover on, hides the sheet's page from VoiceOver (accessibilityViewIsModal)", async () => {
    await sheet(COVER);
    expect(screen.getByTestId("sheet-switcher-cover")).toHaveProp("accessibilityViewIsModal", true);
    expect(screen.queryByText("£52,100")).toBeNull();
    expect(screen.getByText("£52,100", { includeHiddenElements: true })).toBeTruthy();
  });

  it("with the cover off, shows only the sheet's page", async () => {
    await sheet(null);
    const modal = screen.getByTestId("probe-sheet");
    expect(within(modal).getByTestId("sheet-figure")).toBeOnTheScreen();
    expect(screen.queryByTestId("app-switcher-cover")).toBeNull();
  });

  it("outside SessionGate (no provider), draws no cover", async () => {
    await render(
      <ThemeProvider scheme="light">
        <SheetModal visible testID="probe-sheet">
          <Text>Page</Text>
        </SheetModal>
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("app-switcher-cover")).toBeNull();
  });

  it("closed, renders neither the page nor the cover", async () => {
    await sheet(COVER, false);
    expect(screen.queryByTestId("sheet-figure")).toBeNull();
    expect(screen.queryByTestId("app-switcher-cover")).toBeNull();
  });

  it.each(Object.entries(sheetModalStates))("renders the %s state", async (_name, props) => {
    await render(
      <ThemeProvider scheme="light">
        <SheetModal {...props} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("sheet-modal")).toBeOnTheScreen();
  });

  it("keeps an empty style sheet for the native file set", async () => {
    const { result } = await renderHook(() => useTheme(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <ThemeProvider scheme="light">{children}</ThemeProvider>
      ),
    });
    expect(createStyles(result.current)).toEqual({});
  });
});

const appRoot = resolve(__dirname, "../../..");

function sourceFiles(dir: string): Array<string> {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(path);
    }
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const RN = String.raw`["']react-native["']`;
const NAMED_IMPORT = new RegExp(
  String.raw`import\s+(?:type\s+)?(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*${RN}`,
  "g",
);
const BOUND_IMPORT = new RegExp(
  String.raw`import\s+(?:type\s+)?(?:\*\s*as\s+([\w$]+)|([\w$]+))(?:\s*,\s*(?:\{[^}]*\}|\*\s*as\s+([\w$]+)))?\s*from\s*${RN}`,
  "g",
);
const REQUIRE = String.raw`require\(\s*${RN}\s*\)`;
const DESTRUCTURED_REQUIRE = new RegExp(String.raw`\{([^}]*)\}\s*=\s*${REQUIRE}`, "g");
const BOUND_REQUIRE = new RegExp(String.raw`(?:const|let|var)\s+([\w$]+)\s*=\s*${REQUIRE}`, "g");
const REQUIRE_MODAL = new RegExp(String.raw`${REQUIRE}\s*\.\s*Modal\b`);

/** The first name of each entry in `{ a, type b, c as d, e: f }`. */
function listedNames(list: string): Array<string> {
  return list.split(",").map(
    (entry) =>
      entry
        .trim()
        .replace(/^type\s+/, "")
        .split(/[\s:]/)[0] ?? "",
  );
}

/**
 * Whether a file reaches react-native's `Modal`: a named import (beside a default one too), a
 * namespace or default import's `.Modal`, `require("react-native").Modal`, or a destructured or
 * bound `require`.
 */
function usesNativeModal(text: string): boolean {
  const named = [...text.matchAll(NAMED_IMPORT), ...text.matchAll(DESTRUCTURED_REQUIRE)].flatMap(
    (m) => listedNames(m[1] ?? ""),
  );
  if (named.includes("Modal") || REQUIRE_MODAL.test(text)) {
    return true;
  }
  const bindings = [
    ...[...text.matchAll(BOUND_IMPORT)].flatMap((m) => [m[1], m[2], m[3]]),
    ...[...text.matchAll(BOUND_REQUIRE)].map((m) => m[1]),
  ].filter((name): name is string => name !== undefined);
  return bindings.some((name) =>
    new RegExp(String.raw`(?<![\w$.])${name.replaceAll("$", String.raw`\$`)}\s*\.\s*Modal\b`).test(
      text,
    ),
  );
}

describe("usesNativeModal", () => {
  it.each([
    ["a named import", 'import { Modal, View } from "react-native";'],
    ["a type-only named import", 'import type { Modal } from "react-native";'],
    ["a renamed import", 'import { Modal as M } from "react-native";'],
    ["a default with named imports", 'import RN, { Modal } from "react-native";'],
    ["a namespace import's Modal", 'import * as Native from "react-native";\n<Native.Modal />'],
    ["a default import's Modal", 'import ReactNative from "react-native";\nReactNative.Modal'],
    ["a require's Modal", 'const M = require("react-native").Modal;'],
    ["a destructured require", 'const { View, Modal } = require("react-native");'],
  ])("finds %s", (_name, text) => {
    expect(usesNativeModal(text)).toBe(true);
  });

  it.each([
    ["other names", 'import { View, Text } from "react-native";'],
    ["a Modal from elsewhere", 'import { Modal } from "./Modal";'],
    ["a namespace import without Modal", 'import * as Native from "react-native";\nNative.View'],
    ["SheetModal", 'import { SheetModal } from "../SheetModal";'],
  ])("passes %s", (_name, text) => {
    expect(usesNativeModal(text)).toBe(false);
  });
});

describe("the only Modal is SheetWindow", () => {
  const files = ["src", "app"].flatMap((dir) => sourceFiles(join(appRoot, dir)));

  it("finds the app's source files", () => {
    const names = files.map((f) => relative(appRoot, f));
    expect(names).toEqual(
      expect.arrayContaining([
        "src/components/SheetModal/SheetModal.tsx",
        "src/screens/Budget/Budget.tsx",
      ]),
    );
  });

  it("no source file but SheetWindow imports Modal from react-native, so every sheet draws the iOS cover", () => {
    const offenders = files.flatMap((f) =>
      usesNativeModal(readFileSync(f, "utf8")) ? [relative(appRoot, f)] : [],
    );
    expect(offenders).toEqual(["src/components/SheetModal/SheetWindow.tsx"]);
  });
});

/** What the sheet asks for on top of the page's own colour, if anything. */
const iconsAsked = async (props: Partial<SheetModalProps>, theme: "light" | "dark" = "light") => {
  const push = jest.spyOn(StatusBar, "pushStackEntry");
  const pop = jest.spyOn(StatusBar, "popStackEntry");
  const sheet = (visible: boolean) => (
    <ThemeProvider scheme={theme}>
      <SheetModal visible={visible} onRequestClose={jest.fn()} {...props}>
        <Text>Help</Text>
      </SheetModal>
    </ThemeProvider>
  );
  const view = await render(sheet(false));
  expect(push).not.toHaveBeenCalled();
  await view.rerender(sheet(true));
  const styles = push.mock.calls.map(([entry]) => entry.barStyle);
  await view.rerender(sheet(false));
  // Given back as it closes, so the page's own colour returns.
  expect(pop).toHaveBeenCalledTimes(styles.length);
  push.mockRestore();
  pop.mockRestore();
  return styles;
};

describe("the clock and signal icons over a sheet", () => {
  it("are the theme's own on Android where the sheet covers the top", async () => {
    await onPlatform("android", async () => {
      expect(await iconsAsked({ presentationStyle: "pageSheet" })).toEqual(["dark-content"]);
      expect(await iconsAsked({ presentationStyle: "pageSheet" }, "dark")).toEqual([
        "light-content",
      ]);
    });
  });

  it("stay the page's where its top still shows, and on iOS", async () => {
    await onPlatform("android", async () => {
      expect(await iconsAsked({ transparent: true })).toEqual([]);
    });
    await onPlatform("ios", async () => {
      expect(await iconsAsked({ presentationStyle: "pageSheet" })).toEqual([]);
    });
  });
});
