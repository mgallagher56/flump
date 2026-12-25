import { HELP_ARTICLES } from "@flump/copy/help/articles";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HelpAnswer } from "./HelpAnswer";

const [article, ...others] = HELP_ARTICLES.filter(({ topic }) => topic === "budget");

describe("HelpAnswer", () => {
  it("has the short answer, the page, the steps, the questions and what is related", async () => {
    if (!article) {
      throw new Error("No budget article");
    }
    const onOpenPage = jest.fn();
    const onOpenArticle = jest.fn();
    await render(
      <HelpAnswer
        article={article}
        related={others}
        onOpenPage={onOpenPage}
        onOpenArticle={onOpenArticle}
      />,
      { wrapper: ThemeProvider },
    );
    expect(screen.getByText(article.answer)).toBeOnTheScreen();
    expect(
      screen.getByRole("header", { name: "My budget is empty. Where do I start?" }),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("link", { name: "Open Budget" }));
    expect(onOpenPage).toHaveBeenCalledWith("/budget");
    await fireEvent.press(screen.getByTestId("help-answer-related-change-your-breathing-room"));
    expect(onOpenArticle).toHaveBeenCalledWith("change-your-breathing-room");
    expect(screen.queryByTestId("help-answer-website")).toBeNull();
  });
});
