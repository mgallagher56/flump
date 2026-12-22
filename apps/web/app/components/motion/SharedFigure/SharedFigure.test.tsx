import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { SharedFigure } from "./SharedFigure";

describe("SharedFigure", () => {
  it("draws the figure as it is given, and nothing else", () => {
    render(
      <p>
        <SharedFigure name="savings-total">£17,600</SharedFigure>
      </p>,
    );
    expect(screen.getByText("£17,600").getAttribute("data-shared-figure")).toBe("savings-total");
  });

  it("is in the server's page too", () => {
    expect(renderToString(<SharedFigure name="net-worth">£231,400</SharedFigure>)).toContain(
      "£231,400",
    );
  });
});
