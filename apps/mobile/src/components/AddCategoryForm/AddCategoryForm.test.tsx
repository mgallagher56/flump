import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AddCategoryForm } from "./AddCategoryForm";
import type { AddCategoryFormProps } from "./AddCategoryForm";
import { addCategoryFormStates } from "./AddCategoryForm.states";

const draw = (props: AddCategoryFormProps) =>
  render(
    <ThemeProvider scheme="light">
      <AddCategoryForm {...props} />
    </ThemeProvider>,
  );

describe("AddCategoryForm", () => {
  it("adds the name trimmed and in lower case, as web stores it", async () => {
    const onAdd = jest.fn();
    await draw({ ...addCategoryFormStates.empty, onAdd });
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Category name"), " Garden ");
    await user.press(screen.getByRole("button", { name: "Add category" }));
    expect(onAdd).toHaveBeenCalledWith("garden");
  });

  it("a suggestion fills the name; one the budget has is not suggested", async () => {
    const onAdd = jest.fn();
    await draw({ ...addCategoryFormStates.empty, onAdd });
    expect(screen.queryByRole("button", { name: "Pets" })).toBeNull();
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Holidays" }));
    expect(screen.getByRole("button", { name: "Holidays" })).toBeSelected();
    await user.press(screen.getByRole("button", { name: "Add category" }));
    expect(onAdd).toHaveBeenCalledWith("holidays");
  });

  it("asks for a name, and refuses one that exists whatever its case", async () => {
    const onAdd = jest.fn();
    await draw({ ...addCategoryFormStates.empty, onAdd });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Add category" }));
    expect(screen.getByText("Enter a category name")).toBeOnTheScreen();
    await user.type(screen.getByTestId("add-category-name"), "BILLS");
    await user.press(screen.getByRole("button", { name: "Add category" }));
    expect(screen.getByText("This category already exists")).toBeOnTheScreen();
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("stops a name at the budget's 64 character limit", async () => {
    await draw(addCategoryFormStates.empty);
    expect(screen.getByTestId("add-category-name")).toHaveProp("maxLength", 64);
  });

  it.each(Object.entries(addCategoryFormStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<AddCategoryForm {...props} />);
  });
});
