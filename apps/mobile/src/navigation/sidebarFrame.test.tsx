import { render, screen, userEvent } from "@testing-library/react-native";
import { useContext } from "react";
import { Dimensions, StyleSheet } from "react-native";
import {
  SafeAreaFrameContext,
  SafeAreaInsetsContext,
  SafeAreaProvider,
} from "react-native-safe-area-context";
import { Text } from "../components/Text/Text";
import { memorySectionOpenStore } from "../device/sectionOpen";
import { PageAreaWidthContext } from "../theme/pageColumn";
import { SectionOpenProvider } from "../theme/SectionOpenProvider/SectionOpenProvider";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { useWindowControlsRoom } from "../theme/windowControls";
import { ShellContext } from "./shell";
import type { Shell } from "./shell";
import { SidebarFrame } from "./sidebarFrame";
import { useSidebarNav } from "./sidebarMode";

let mockPathname = "/";
jest.mock("expo-router", () => ({
  ...jest.requireActual<typeof import("expo-router")>("expo-router"),
  usePathname: () => mockPathname,
}));
jest.mock("./phoneTabs", () => ({
  ...jest.requireActual<typeof import("./phoneTabs")>("./phoneTabs"),
  usePhoneTabs: () => ({ profile: { data: undefined }, waiting: false }),
}));
jest.mock("../data/imports", () => ({
  ...jest.requireActual<typeof import("../data/imports")>("../data/imports"),
  useWaitingImports: () => ({ waiting: 0 }),
}));
jest.mock("./sidebarNav", () => ({
  ...jest.requireActual<typeof import("./sidebarNav")>("./sidebarNav"),
  useOpenFromSidebar: () => jest.fn(),
}));
jest.mock("./quickActions", () => ({
  ...jest.requireActual<typeof import("./quickActions")>("./quickActions"),
  useOpenQuickAction: () => jest.fn(),
  openQuickActionsSettings: jest.fn(),
}));

const shell: Shell = {
  offline: false,
  signOut: jest.fn(),
  retry: jest.fn(),
  marketingOrigin: "https://example.test",
  webAppOrigin: null,
};

/** What a page inside the frame is told: the area's width, its safe areas, its frame, the mode. */
function Probe() {
  const width = useContext(PageAreaWidthContext);
  const insets = useContext(SafeAreaInsetsContext);
  const frame = useContext(SafeAreaFrameContext);
  const sidebar = useSidebarNav();
  return (
    <Text testID="probe">
      {`width ${String(width)}, left ${String(insets?.left)}, right ${String(insets?.right)}, x ${String(frame?.x)}, sidebar ${String(sidebar)}`}
    </Text>
  );
}

/** The probe's line, as the test expects it. */
const told = (width: number | null, left: number, right: number, x: number, sidebar: boolean) =>
  `width ${String(width)}, left ${left}, right ${right}, x ${x}, sidebar ${String(sidebar)}`;

const INSETS = { top: 24, right: 0, bottom: 20, left: 0 };

/** The frame, its remembered sections in `sections`. */
const frameUi = (width: number, insets = INSETS, sections = memorySectionOpenStore()) => (
  <SafeAreaProvider initialMetrics={{ insets, frame: { x: 0, y: 0, width, height: 820 } }}>
    <ThemeProvider scheme="light">
      <SectionOpenProvider store={sections}>
        <ShellContext.Provider value={shell}>
          <SidebarFrame>
            <Probe />
          </SidebarFrame>
        </ShellContext.Provider>
      </SectionOpenProvider>
    </ThemeProvider>
  </SafeAreaProvider>
);

/** Renders the frame in a window `width` wide, with the window's own safe areas. */
async function frameIn(width: number, insets = INSETS, fontScale = 1) {
  jest.spyOn(Dimensions, "get").mockReturnValue({ width, height: 820, scale: 2, fontScale });
  await render(frameUi(width, insets));
  return screen.getByTestId("probe");
}

/** Says the room a page here leaves for the window's buttons. */
function Room() {
  return <Text testID="room">{JSON.stringify(useWindowControlsRoom())}</Text>;
}

const toggle = (name: string) => userEvent.setup().press(screen.getByRole("button", { name }));

describe("SidebarFrame", () => {
  beforeEach(() => {
    mockPathname = "/";
  });
  afterEach(() => jest.restoreAllMocks());

  it("beside the sidebar, hands the pages the area's width, past the sidebar and its hairline", async () => {
    const seen = await frameIn(1180);
    expect(screen.getByTestId("sidebar")).toBeOnTheScreen();
    // 1180 less the 264 point sidebar and the hairline at its edge.
    expect(seen).toHaveTextContent(
      told(1180 - 264 - StyleSheet.hairlineWidth, 0, 0, 264 + StyleSheet.hairlineWidth, true),
    );
  });

  it("with no sidebar, the pages' first frame knows a resized iPad window's own buttons", async () => {
    const insets = { top: 32, right: 0, bottom: 10, left: 0 };
    const metrics = {
      insets,
      verticalCornerAdaptedInsets: { ...insets, top: 75 },
      horizontalCornerAdaptedInsets: { ...insets, left: 66 },
    };
    const drawAt = async (width: number) => {
      jest.spyOn(Dimensions, "get").mockReturnValue({ width, height: 820, scale: 2, fontScale: 1 });
      const frame = { x: 0, y: 0, width, height: 820 };
      await render(
        <SafeAreaProvider initialMetrics={{ ...metrics, frame }}>
          <ThemeProvider scheme="light">
            <ShellContext.Provider value={shell}>
              <SidebarFrame>
                <Room />
              </SidebarFrame>
            </ShellContext.Provider>
          </ThemeProvider>
        </SafeAreaProvider>,
      );
    };
    await drawAt(375);
    expect(screen.getByTestId("room")).toHaveTextContent('{"top":43,"left":66}');
    await screen.unmount();
    // Beside the sidebar, which sits under the buttons, the pages have none.
    await drawAt(1180);
    expect(screen.getByTestId("room")).toHaveTextContent('{"top":0,"left":0}');
  });

  it("with a left safe area, the sidebar takes it: the pages start past both, with no left inset", async () => {
    const seen = await frameIn(1180, { top: 0, right: 48, bottom: 20, left: 48 });
    // 1180 less the 48 point cutout, the 264 point sidebar and the hairline.
    expect(seen).toHaveTextContent(
      told(
        1180 - 48 - 264 - StyleSheet.hairlineWidth,
        0,
        48,
        48 + 264 + StyleSheet.hairlineWidth,
        true,
      ),
    );
  });

  it("at 200% text the sidebar is twice as wide, so its names keep their room, and the pages start past it", async () => {
    const seen = await frameIn(1180, undefined, 2);
    expect(screen.getByTestId("sidebar")).toBeOnTheScreen();
    expect(seen).toHaveTextContent(
      told(1180 - 528 - StyleSheet.hairlineWidth, 0, 0, 528 + StyleSheet.hairlineWidth, true),
    );
  });

  it("at 200% text an iPad mini in portrait (744) keeps the tab bar: no room for the wider sidebar", async () => {
    const seen = await frameIn(744, { top: 24, right: 0, bottom: 20, left: 0 }, 2);
    expect(screen.queryByTestId("sidebar")).toBeNull();
    expect(seen).toHaveTextContent(told(null, 0, 0, 0, false));
  });

  it("narrower than 600, no sidebar: the pages keep the window's safe areas and no area width", async () => {
    const seen = await frameIn(599, { top: 0, right: 0, bottom: 20, left: 12 });
    expect(screen.queryByTestId("sidebar")).toBeNull();
    expect(seen).toHaveTextContent(told(null, 12, 0, 0, false));
  });

  it("hidden for the check-in, the pages fill the window, still in sidebar mode", async () => {
    mockPathname = "/check-in";
    const seen = await frameIn(1180, { top: 0, right: 0, bottom: 20, left: 30 });
    expect(screen.queryByTestId("sidebar")).toBeNull();
    expect(seen).toHaveTextContent(told(null, 30, 0, 0, true));
  });

  const RAIL = 72 + StyleSheet.hairlineWidth;
  const OPEN = 264 + StyleSheet.hairlineWidth;

  it("upright (744 by 820) starts collapsed, and gives the pages the room", async () => {
    const seen = await frameIn(744);
    expect(seen).toHaveTextContent(told(744 - RAIL, 0, 0, RAIL, true));
    expect(screen.getByRole("button", { name: "Expand menu" })).toBeOnTheScreen();
  });

  it("remembers the choice, upright and on its side apart", async () => {
    jest.useRealTimers();
    const sections = memorySectionOpenStore();
    const size = jest.spyOn(Dimensions, "get");
    const at = async (width: number) => {
      size.mockReturnValue({ width, height: 820, scale: 2, fontScale: 1 });
      return render(frameUi(width, INSETS, sections));
    };
    const wide = await at(1180);
    await toggle("Collapse menu");
    expect(screen.getByTestId("probe")).toHaveTextContent(`width ${1180 - RAIL}`, { exact: false });
    await wide.unmount();
    const upright = await at(744);
    await toggle("Expand menu");
    expect(screen.getByTestId("probe")).toHaveTextContent(`width ${744 - OPEN}`, { exact: false });
    await upright.unmount();
    const again = await at(1180);
    expect(screen.getByRole("button", { name: "Expand menu" })).toBeOnTheScreen();
    await again.unmount();
    await at(744);
    expect(screen.getByRole("button", { name: "Collapse menu" })).toBeOnTheScreen();
  });

  it("collapses by itself in Settings, and is as it was on leaving", async () => {
    jest.useRealTimers();
    const sections = memorySectionOpenStore();
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 1180, height: 820, scale: 2, fontScale: 1 });
    const view = await render(frameUi(1180, INSETS, sections));
    expect(screen.getByRole("button", { name: "Collapse menu" })).toBeOnTheScreen();
    const go = async (path: string) => {
      mockPathname = path;
      await view.rerender(frameUi(1180, INSETS, sections));
    };
    await go("/settings");
    await toggle("Expand menu");
    expect(screen.getByRole("button", { name: "Collapse menu" })).toBeOnTheScreen();
    await toggle("Collapse menu");
    await go("/budget");
    expect(screen.getByRole("button", { name: "Collapse menu" })).toBeOnTheScreen();
    // Opened in Settings last time, it still starts collapsed the next.
    await go("/settings");
    await toggle("Expand menu");
    await go("/budget");
    await go("/settings");
    expect(screen.getByRole("button", { name: "Expand menu" })).toBeOnTheScreen();
    expect(sections.read("app.side-menu")).toBeUndefined();
  });
});
