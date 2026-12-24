import { render } from "@testing-library/react-native";
import { hostElements } from "../../testing/hostTree";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PageWash } from "./PageWash";

describe("PageWash", () => {
  it("fills the top half of the page and no more", async () => {
    await render(
      <ThemeProvider scheme="light">
        <PageWash tint="surface.tint.sky" />
      </ThemeProvider>,
    );
    const svg = hostElements().find((node) => node.type === "RNSVGSvgView");
    expect(svg?.props).toMatchObject({ bbWidth: "100%", bbHeight: "50%" });
  });
});
