import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions } from "react-native";
import { PageLayoutContext } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { OrbBand } from "./OrbBand";
import { orbBandStates } from "./OrbBand.states";
import { BAND_ORBS, ORB_BAND_HEIGHT, orbBandScale, scaledOrb } from "./OrbBand.styles";

async function draw(fontScale = 1, window = { width: 390, height: 800 }) {
  jest.spyOn(Dimensions, "get").mockReturnValue({ ...window, scale: 2, fontScale });
  const layout = { wide: false, contentWidth: window.width - 2 * 16, columns: 1 } as const;
  await render(
    <ThemeProvider scheme="light">
      <PageLayoutContext.Provider value={layout}>
        <OrbBand {...orbBandStates.still} />
      </PageLayoutContext.Provider>
    </ThemeProvider>,
  );
  // Let the accessibility settings answer.
  await act(async () => {});
  return screen.queryByTestId("orb-band", { includeHiddenElements: true });
}

/** How far across the page the orbs reach from its right edge, as a share of its content width. */
const reach = (width: number, height: number) => {
  const scale = orbBandScale(width - 2 * 16, height);
  const orbs = BAND_ORBS.map((orb) => scaledOrb(orb, scale));
  return Math.max(...orbs.map(({ size, right }) => right + size)) / (width - 2 * 16);
};

describe("OrbBand", () => {
  afterEach(() => jest.restoreAllMocks());

  it("is decoration: no touches, hidden from screen readers", async () => {
    const band = await draw();
    expect(band?.props.pointerEvents).toBe("none");
    expect(band?.props.accessibilityElementsHidden).toBe(true);
    expect(band?.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(band?.children).toHaveLength(4);
  });

  it("every orb stays inside the band and a 320 point phone's column, clear of the words", () => {
    for (const { size, right, top } of BAND_ORBS) {
      expect(top + size).toBeLessThanOrEqual(ORB_BAND_HEIGHT);
      expect(right + size).toBeLessThanOrEqual(320 - 2 * 16);
    }
  });

  it("fills a wide phone as it fills a 390 point one, with no empty left half", async () => {
    expect(reach(597, 1330)).toBeCloseTo(reach(390, 844), 1);
    expect(reach(597, 1330)).toBeLessThanOrEqual(1);
    const band = await draw(1, { width: 597, height: 1330 });
    expect(band).toHaveStyle({ height: 181 });
    expect(band?.children[0]).toHaveStyle({ width: 169, height: 169 });
  });

  it("keeps its drawn size on a small phone, a phone on its side and where no page is measured", () => {
    expect(orbBandScale(320 - 2 * 16, 568)).toBe(1);
    expect(orbBandScale(812, 390)).toBe(1);
    expect(orbBandScale(0, 844)).toBe(1);
    // A tablet stops at the way-in column's width.
    expect(orbBandScale(720, 1180) * 358).toBeCloseTo(560);
  });

  it("is gone at large text", async () => {
    jest
      .spyOn(AccessibilityInfo, "isReduceTransparencyEnabled")
      .mockReturnValue(new Promise(() => {}));
    expect(await draw(2)).toBeNull();
    expect(screen.queryByTestId("orb-band-room")).toBeNull();
  });

  it("holds its room until the phone's settings answer, so the heading does not move", async () => {
    jest
      .spyOn(AccessibilityInfo, "isReduceTransparencyEnabled")
      .mockReturnValue(new Promise(() => {}));
    expect(await draw()).toBeNull();
    expect(screen.getByTestId("orb-band-room")).toHaveStyle({ height: ORB_BAND_HEIGHT });
  });

  it("is gone under Reduce transparency, as the grain", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(true);
    expect(await draw()).toBeNull();
    // Nor is its room held once that is known.
    expect(screen.queryByTestId("orb-band-room")).toBeNull();
  });
});
