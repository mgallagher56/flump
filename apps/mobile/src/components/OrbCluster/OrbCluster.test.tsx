import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { OrbCluster } from "./OrbCluster";
import { orbClusterStates } from "./OrbCluster.states";
import { orbSource, SMALL_FILE_MAX } from "./OrbCluster.styles";

jest.mock("../../../assets/orbs/teal-light.webp", () => "large-teal-light");
jest.mock("../../../../../packages/ui/src/assets/orbs/teal-light.webp", () => "teal-light");
jest.mock("../../../../../packages/ui/src/assets/orbs/rose-dark.webp", () => "rose-dark");

const HIDDEN = { includeHiddenElements: true } as const;

let reduceTransparency = false;
beforeEach(() => {
  reduceTransparency = false;
  jest
    .spyOn(Dimensions, "get")
    .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
  jest
    .spyOn(AccessibilityInfo, "isReduceTransparencyEnabled")
    .mockImplementation(async () => reduceTransparency);
  jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "isDarkerSystemColorsEnabled").mockResolvedValue(false);
});
afterEach(() => jest.restoreAllMocks());

async function draw(textScale = 1) {
  await render(
    <ThemeProvider scheme="light" textScale={textScale}>
      <OrbCluster {...orbClusterStates.welcome} />
    </ThemeProvider>,
  );
  await act(async () => {});
}

describe("OrbCluster", () => {
  it("draws each orb, hidden from screen readers", async () => {
    await draw();
    const cluster = await screen.findByTestId("orb-cluster", HIDDEN);
    expect(cluster.children).toHaveLength(orbClusterStates.welcome.orbs.length);
    expect(screen.queryByTestId("orb-cluster")).toBeNull();
  });

  it("is gone where the phone asks for plainer surfaces, and at large text", async () => {
    reduceTransparency = true;
    await draw();
    expect(screen.queryByTestId("orb-cluster", HIDDEN)).toBeNull();
    await screen.unmount();
    reduceTransparency = false;
    await draw(2);
    expect(screen.queryByTestId("orb-cluster", HIDDEN)).toBeNull();
  });

  it("draws a large orb from the larger file, and a tone with none from the small one", () => {
    const at = { x: 0, y: 0 };
    expect(orbSource({ tone: "teal", size: SMALL_FILE_MAX + 1, ...at }, "light")).toBe(
      "large-teal-light",
    );
    expect(orbSource({ tone: "teal", size: SMALL_FILE_MAX, ...at }, "light")).toBe("teal-light");
    expect(orbSource({ tone: "rose", size: 200, ...at }, "dark")).toBe("rose-dark");
  });
});
