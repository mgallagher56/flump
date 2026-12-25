import { render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlusTag } from "./PlusTag";

describe("PlusTag", () => {
  it("says Plus", async () => {
    await render(
      <ThemeProvider scheme="light">
        <PlusTag />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("plus-tag")).toHaveTextContent("Plus");
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<PlusTag />);
  });
});
