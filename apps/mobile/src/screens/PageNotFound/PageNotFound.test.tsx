import { render, screen, userEvent } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PageNotFound } from "./PageNotFound";

describe("PageNotFound", () => {
  it.each([
    ["more", "The link may be old. Go to More to find what you need.", "Go to More"],
    ["home", "The link may be old or mistyped.", "Go to Home"],
    [
      "calculators",
      "The link may be old. Go to calculators to find what you need.",
      "Go to calculators",
    ],
  ] as const)(
    "way %s: says the page was not found and offers one way back",
    async (way, body, label) => {
      jest.useRealTimers();
      const onGo = jest.fn();
      await render(
        <ThemeProvider scheme="light">
          <PageNotFound way={way} onGo={onGo} />
        </ThemeProvider>,
      );
      expect(screen.getByRole("header", { name: "We could not find that page" })).toBeOnTheScreen();
      expect(screen.getByText(body)).toBeOnTheScreen();
      expect(screen.getAllByRole("button")).toHaveLength(1);
      await userEvent.setup().press(screen.getByRole("button", { name: label }));
      expect(onGo).toHaveBeenCalledTimes(1);
    },
  );

  it("shows the app's own not-found picture in the logo's place, hidden from screen readers", async () => {
    await render(
      <ThemeProvider scheme="light">
        <PageNotFound way="home" onGo={jest.fn()} />
      </ThemeProvider>,
    );
    const picture = screen.getByTestId("page-not-found-picture", { includeHiddenElements: true });
    expect(picture.props.accessibilityElementsHidden).toBe(true);
    // not-found-app is 300 by 214 grid units, at web's sm size (280 points at most).
    expect(StyleSheet.flatten(picture.props.style)).toMatchObject({
      maxWidth: 280,
      aspectRatio: 300 / 214,
    });
    // The logo is drawn with radial gradients and the picture with none: no logo here.
    expect(JSON.stringify(screen.toJSON())).not.toContain("RNSVGRadialGradient");
  });
  it("the calculators way holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<PageNotFound way="calculators" onGo={jest.fn()} />);
  });
});
