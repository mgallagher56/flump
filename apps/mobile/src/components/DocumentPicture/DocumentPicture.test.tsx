import { dark, light } from "@flump/tokens/native";
import { documentDefinitions, documentScenes, walkDocument } from "@repo/ui/illustration-data";
import type { DocumentScene } from "@repo/ui/illustration-data";
import { render, screen } from "@testing-library/react-native";
import { processColor } from "react-native";
import { hostElements, stringProp } from "../../testing/hostTree";
import type { HostElement } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { DocumentPicture } from "./DocumentPicture";
import { documentPictureStates } from "./DocumentPicture.states";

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
    const [svg] = nodes("RNSVGSvgView");
    expect(svg?.props).toMatchObject({
      vbWidth: 300,
      vbHeight: 214,
      align: "xMidYMid",
      meetOrSlice: 0,
    });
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
