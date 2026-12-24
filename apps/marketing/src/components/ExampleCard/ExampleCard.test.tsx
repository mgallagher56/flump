import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { ExampleCard } from "./ExampleCard";
import { body } from "./ExampleCard.styles";

describe("ExampleCard", () => {
  it("heads its picture with a title and a line, and tags it as an example", () => {
    render(
      <ExampleCard sub="Dinner: £90.00" title="Equally">
        picture
      </ExampleCard>,
    );
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("Equally");
    expect(screen.getByText("Dinner: £90.00")).toBeInstanceOf(HTMLParagraphElement);
    expect(screen.getAllByText("Example")).toHaveLength(1);
  });

  it("has no tag on a card with no figure", () => {
    render(
      <ExampleCard example={false} title="Share a link">
        picture
      </ExampleCard>,
    );
    expect(screen.queryByText("Example")).toBeNull();
  });

  it("spreads its content over the card only when asked to fill it", () => {
    const { rerender } = render(<ExampleCard title="Equally">picture</ExampleCard>);
    expect(screen.getByText("picture").className).toBe(body({ fill: false }));
    rerender(
      <ExampleCard fill title="Equally">
        picture
      </ExampleCard>,
    );
    expect(screen.getByText("picture").className).toBe(body({ fill: true }));
    expect(body({ fill: true })).not.toBe(body({ fill: false }));
  });
});
