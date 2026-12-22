import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PAGE_FIGURE } from "../PageTransition/PageTransition.styles";
import { SharedFigure } from "./SharedFigure";

const transition = vi.hoisted(() => vi.fn());
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  ViewTransition: ({ children, ...props }: { children: ReactNode }) => {
    transition(props);
    return children;
  },
}));

afterEach(() => document.documentElement.removeAttribute("data-motion"));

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

  it("is carried by its name, and not with reduced motion", () => {
    const { unmount } = render(<SharedFigure name="net-worth">£231,400</SharedFigure>);
    expect(transition).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "figure-net-worth", share: PAGE_FIGURE }),
    );
    unmount();
    document.documentElement.setAttribute("data-motion", "reduce");
    render(<SharedFigure name="net-worth">£231,400</SharedFigure>);
    expect(transition).toHaveBeenLastCalledWith(expect.objectContaining({ share: "none" }));
  });
});
