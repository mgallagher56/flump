import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HelpSteps } from "./HelpSteps";
import { helpStepsStates } from "./HelpSteps.states";

describe("HelpSteps", () => {
  it("reads each step out as one line with its number and no marks", async () => {
    await render(<HelpSteps {...helpStepsStates.Default} />, { wrapper: ThemeProvider });
    expect(screen.getByLabelText("3. Select Save, then Finish editing.")).toBeOnTheScreen();
    expect(screen.getByText("Edit budget")).toBeOnTheScreen();
    expect(screen.queryByText(/\*\*/)).toBeNull();
  });
});
