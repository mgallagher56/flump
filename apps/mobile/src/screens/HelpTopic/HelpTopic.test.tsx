import { HELP_ARTICLES } from "@flump/copy/help/articles";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HelpTopic } from "./HelpTopic";

it("lists a topic's answers by name and opens one", async () => {
  const onOpenArticle = jest.fn();
  await render(
    <HelpTopic
      articles={HELP_ARTICLES.filter(({ topic }) => topic === "budget")}
      onOpenArticle={onOpenArticle}
    />,
    { wrapper: ThemeProvider },
  );
  expect(screen.getAllByRole("link")).toHaveLength(2);
  await fireEvent.press(screen.getByRole("link", { name: "Add a bill or a regular cost" }));
  expect(onOpenArticle).toHaveBeenCalledWith("add-a-bill");
});
