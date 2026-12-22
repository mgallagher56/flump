import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { SharedFigure } from "./SharedFigure";

afterEach(() => vi.restoreAllMocks());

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

  it("is carried from one page to the next by its name", async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(20, 100, 80, 20),
    );
    const figure = <SharedFigure name="net-worth">£231,400</SharedFigure>;
    const view = render(<div key="home">{figure}</div>);
    expect(document.querySelector("[data-carried]")).toBeNull();
    await act(async () => view.rerender(<div key="accounts">{figure}</div>));
    expect(document.querySelector("[data-carried]")?.getAttribute("data-carried")).toBe("£231,400");
    view.unmount();
  });
});
