import { dark, light } from "@flump/tokens/native";
import {
  DOCUMENT_GRID_WIDTH,
  documentDefinitions,
  documentEffects,
  documentScenes,
  walkDocument,
} from "@repo/ui/illustration-data";
import type { DocumentScene, DocumentShape } from "@repo/ui/illustration-data";
import { render, screen } from "@testing-library/react-native";
import { processColor } from "react-native";
import { hostElements, stringProp } from "../../testing/hostTree";
import type { HostElement } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { DocumentPicture } from "./DocumentPicture";
import { documentPictureStates } from "./DocumentPicture.states";
import { SHADOW_BLEED, SHADOW_FILTER_REGION } from "./DocumentPicture.styles";

const HIDDEN = { includeHiddenElements: true } as const;

async function draw(scene: DocumentScene, scheme: "light" | "dark" = "light", size?: "sm") {
  await render(
    <ThemeProvider scheme={scheme}>
      <DocumentPicture scene={scene} size={size} testID="p" />
    </ThemeProvider>,
  );
}

/** Every host node of one type in the drawn tree, depth first. */
const nodes = (type: string): Array<HostElement> =>
  hostElements().filter((node) => node.type === type);

/** The text a react-native-svg text or span node draws; undefined when it holds none itself. */
const contentOf = (node: HostElement): string | undefined => stringProp(node, "content");

/** The colour react-native-svg was given, as the number React Native turns a colour into. */
function fillOf(node: HostElement | undefined): number | undefined {
  const fill: unknown = node?.props.fill;
  if (typeof fill !== "object" || fill === null || !("payload" in fill)) {
    return undefined;
  }
  return typeof fill.payload === "number" ? fill.payload : undefined;
}

const byText = (a: string, b: string) => a.localeCompare(b);

/** A percentage string such as "-50%" as a fraction. */
const pct = (v: string) => Number.parseFloat(v) / 100;

describe("DocumentPicture", () => {
  it("is decoration: hidden from screen readers and takes no touches", async () => {
    await draw("empty-accounts");
    const picture = screen.getByTestId("p", HIDDEN);
    expect(picture.props.accessibilityElementsHidden).toBe(true);
    expect(picture.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(picture.props.pointerEvents).toBe("none");
    expect(screen.queryByTestId("p")).toBeNull();
  });

  it("keeps the picture's own shape, so the whole picture shows at any width", async () => {
    await draw("not-found-app", "light", "sm");
    // not-found-app is 300 by 214 grid units; sm grows to 280 points at most, as web's sm.
    expect(viewStyle(screen.getByTestId("p", HIDDEN).props.style)).toMatchObject({
      width: "100%",
      maxWidth: 280,
      aspectRatio: 300 / 214,
    });
    // The drawing hangs over the box by the shadow's reach on every side, at the same scale.
    const [svg] = nodes("RNSVGSvgView");
    expect(svg?.props).toMatchObject({
      minX: -34,
      minY: -34,
      vbWidth: 300 + 68,
      vbHeight: 214 + 68,
      align: "xMidYMid",
      meetOrSlice: 0,
    });
    const hang = viewStyle(nodes("View").find((node) => node.props.testID !== "p")?.props.style);
    expect(hang).toMatchObject({
      position: "absolute",
      left: `${-(34 / 300) * 100}%`,
      right: `${-(34 / 300) * 100}%`,
      top: `${-(34 / 214) * 100}%`,
      bottom: `${-(34 / 214) * 100}%`,
    });
  });

  // The light "No bank login" pill's shadow was cut off in a straight line at the picture's
  // bottom edge on Android (4 December 2026): react-native-svg clips to its view, where web's SVG
  // lets the shadow overflow. Every shadow must fade out inside what is drawn.
  it.each(documentScenes)("has room for every soft shadow in %s", (scene) => {
    const { offsetY, inset, blur } = documentEffects.shadow;
    const fade = blur * 3;
    const picture = documentDefinitions[scene];
    const corners: Array<[number, number]> = [];
    const visit = (pieces: ReadonlyArray<DocumentShape>, ox: number, oy: number) => {
      for (const p of pieces) {
        if (p.kind !== "piece") {
          continue;
        }
        if (p.shadow && !p.bare) {
          // Offsets add up but a parent's turn is not applied, so a shadow inside another piece
          // would be under-checked: none is, and this keeps it that way.
          expect(ox === 0 && oy === 0).toBe(true);
          // The shadow box's corners, turned with the piece about its middle.
          const a = (p.rotate * Math.PI) / 180;
          const [cx, cy] = [p.width / 2, p.height / 2];
          for (const [x, y] of [
            [inset, offsetY],
            [p.width - inset, offsetY],
            [inset, offsetY + p.height],
            [p.width - inset, offsetY + p.height],
          ] as const) {
            const [dx, dy] = [x - cx, y - cy];
            corners.push([
              ox + p.x + cx + dx * Math.cos(a) - dy * Math.sin(a),
              oy + p.y + cy + dx * Math.sin(a) + dy * Math.cos(a),
            ]);
          }
          // The filter region, as fractions of the shadow box, holds the whole blur.
          const shadowWidth = p.width - inset * 2;
          expect(-pct(SHADOW_FILTER_REGION.x) * shadowWidth).toBeGreaterThanOrEqual(fade);
          expect(-pct(SHADOW_FILTER_REGION.y) * p.height).toBeGreaterThanOrEqual(fade);
          const right = pct(SHADOW_FILTER_REGION.width) + pct(SHADOW_FILTER_REGION.x) - 1;
          const below = pct(SHADOW_FILTER_REGION.height) + pct(SHADOW_FILTER_REGION.y) - 1;
          expect(right * shadowWidth).toBeGreaterThanOrEqual(fade);
          expect(below * p.height).toBeGreaterThanOrEqual(fade);
        }
        visit(p.shapes, ox + p.x, oy + p.y);
      }
    };
    visit(picture.pieces, 0, 0);
    for (const [x, y] of corners) {
      expect(x - fade).toBeGreaterThanOrEqual(-SHADOW_BLEED);
      expect(y - fade).toBeGreaterThanOrEqual(-SHADOW_BLEED);
      expect(x + fade).toBeLessThanOrEqual(DOCUMENT_GRID_WIDTH + SHADOW_BLEED);
      expect(y + fade).toBeLessThanOrEqual(picture.height + SHADOW_BLEED);
    }
  });

  it("grows to 320 points by default, web's md", async () => {
    await draw("empty-debt");
    expect(viewStyle(screen.getByTestId("p", HIDDEN).props.style).maxWidth).toBe(320);
  });

  it("draws the app's not-found variant, whose tabs read Home and Accounts (A12)", async () => {
    await draw("not-found-app");
    const words = nodes("RNSVGTSpan").map(contentOf);
    expect(words).toEqual(expect.arrayContaining(["Home", "Accounts"]));
  });

  it.each(documentScenes)("draws every line of sample text in %s", async (scene) => {
    await draw(scene);
    const expected = walkDocument(documentDefinitions[scene]).flatMap(({ shape }) =>
      shape.kind === "text" ? shape.lines : shape.kind === "tag" ? ["Example"] : [],
    );
    const drawn = [...nodes("RNSVGTSpan"), ...nodes("RNSVGText")].flatMap((node) => {
      const content = contentOf(node);
      return content === undefined ? [] : [content];
    });
    expect(drawn.sort(byText)).toEqual([...expected].sort(byText));
  });

  it.each([
    ["light", light.colors],
    ["dark", dark.colors],
  ] as const)("takes its colours from the native theme in %s", async (scheme, colours) => {
    await draw("empty-accounts", scheme);
    const rects = nodes("RNSVGRect");
    // The first piece of empty-accounts is a paper card with a shadow: the shadow first, then
    // the card in material.paper.fill.
    const shadow = rects.find((rect) => rect.props.filter);
    expect(fillOf(shadow)).toBe(processColor(colours["surface.contrast"]));
    expect(shadow?.props.fillOpacity).toBe(scheme === "light" ? 0.14 : 0.6);
    const paper = processColor(colours["material.paper.fill"]);
    expect(rects.some((rect) => fillOf(rect) === paper)).toBe(true);
  });

  it("blurs the shadow by the shared effect's 8 units", async () => {
    await draw("empty-accounts");
    expect(nodes("RNSVGFeGaussianBlur")[0]?.props).toMatchObject({
      stdDeviationX: 8,
      stdDeviationY: 8,
    });
  });

  it.each(Object.entries(documentPictureStates))("%s renders", async (_name, props) => {
    await draw(props.scene, "light", "size" in props ? props.size : undefined);
    expect(nodes("RNSVGSvgView")).toHaveLength(1);
  });
});
