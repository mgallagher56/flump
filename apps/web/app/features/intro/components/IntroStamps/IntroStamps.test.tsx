import { render } from "@testing-library/react";
import { expect, it } from "vite-plus/test";
import { SECTION_SWITCH_TILE } from "../../introVisuals";
import { IntroStamps } from "./IntroStamps";

it("draws one stamp for each, with no scene", () => {
  const { container } = render(
    <IntroStamps tiles={[SECTION_SWITCH_TILE.tax, SECTION_SWITCH_TILE.mortgage]} />,
  );
  expect(container.querySelector("svg[data-scene]")).toBeNull();
  expect(container.querySelector("[data-intro-tiles]")?.children).toHaveLength(2);
});
