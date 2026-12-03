import { render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { Illustration } from "../Illustration/Illustration";
import {
  DOCUMENT_GRID_WIDTH,
  documentDefinitions,
  documentScenes,
} from "../Illustration/Illustration.documents";
import { DocumentIllustration } from "./DocumentIllustration";
import { documentRecipe } from "./DocumentIllustration.styles";

describe("DocumentIllustration", () => {
  it("draws a decorative, hidden picture that is still by default", () => {
    const { container } = render(<DocumentIllustration id="art" scene="empty-debt" />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("focusable")).toBe("false");
    expect(svg?.getAttribute("role")).toBe("presentation");
    expect(svg?.getAttribute("data-variant")).toBe("document");
    expect(svg?.getAttribute("data-scene")).toBe("empty-debt");
    expect(svg?.getAttribute("data-testid")).toBe("art");
    expect(svg?.hasAttribute("data-scene-settle")).toBe(false);
    expect(svg?.hasAttribute("data-palette")).toBe(false);
    expect(svg?.getAttribute("class")).toBe(documentRecipe({ size: "md" }));
    expect(svg?.getAttribute("viewBox")).toBe(
      `0 0 ${DOCUMENT_GRID_WIDTH} ${documentDefinitions["empty-debt"].height}`,
    );
  });

  it("opts in to settle and the orb palette", () => {
    const { container } = render(
      <DocumentIllustration palette="orb" scene="feature-ai-connection" settle size="sm" />,
    );
    const svg = container.querySelector("svg");
    expect(svg?.hasAttribute("data-scene-settle")).toBe(true);
    expect(svg?.getAttribute("data-palette")).toBe("orb");
    expect(svg?.getAttribute("class")).toBe(documentRecipe({ size: "sm" }));
  });

  it.each(documentScenes)("renders %s exactly as Illustration variant=document", (scene) => {
    for (const size of ["sm", "md", "lg", "xl"] as const) {
      for (const palette of ["app", "orb"] as const) {
        for (const settle of [false, true]) {
          expect(
            renderToStaticMarkup(
              <DocumentIllustration palette={palette} scene={scene} settle={settle} size={size} />,
            ),
          ).toBe(
            renderToStaticMarkup(
              <Illustration
                palette={palette}
                scene={scene}
                settle={settle}
                size={size}
                variant="document"
              />,
            ),
          );
        }
      }
    }
  });
});
