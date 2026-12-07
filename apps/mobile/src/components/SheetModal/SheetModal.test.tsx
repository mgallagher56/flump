import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { render, renderHook, screen, within } from "@testing-library/react-native";
import type { ReactElement, ReactNode } from "react";
import { Platform, View } from "react-native";
import { SwitcherCoverContext } from "../../navigation/switcherCover";
import { ThemeProvider, useTheme } from "../../theme/ThemeProvider";
import { Text } from "../Text";
import { SheetModal } from "./SheetModal";
import { sheetModalStates } from "./SheetModal.states";
import { createStyles } from "./SheetModal.styles";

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

afterEach(() => jest.restoreAllMocks());

describe("SheetModal", () => {
  it("on iOS with the app switcher cover on, draws the cover inside the sheet, over its page", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    await sheet(COVER);
    const modal = screen.getByTestId("probe-sheet");
    expect(within(modal).getByTestId("app-switcher-cover")).toBeOnTheScreen();
    // The last child, so it is drawn over the page the sheet shows.
    expect(modal.children.at(-1)).toBe(screen.getByTestId("sheet-switcher-cover"));
  });

  it("with the cover on, hides the sheet's page from VoiceOver (accessibilityViewIsModal)", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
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

/** The names a file imports from react-native, or reaches as `<namespace>.Modal`. */
function usesNativeModal(text: string): boolean {
  const named = [
    ...text.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["']react-native["']/g),
  ]
    .flatMap((m) => (m[1] ?? "").split(","))
    .map((name) => name.trim().split(/\s+/)[0]);
  return named.includes("Modal") || /\b(?:RN|ReactNative)\.Modal\b/.test(text);
}

describe("the only Modal is SheetModal", () => {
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

  it("no source file but SheetModal imports Modal from react-native, so every sheet draws the iOS cover", () => {
    const offenders = files.flatMap((f) =>
      usesNativeModal(readFileSync(f, "utf8")) ? [relative(appRoot, f)] : [],
    );
    expect(offenders).toEqual(["src/components/SheetModal/SheetModal.tsx"]);
  });
});
