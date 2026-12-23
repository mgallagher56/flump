import { render, screen, userEvent } from "@testing-library/react-native";
import { Linking } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { LegalLinks } from "./LegalLinks";
import { legalLinksStates } from "./LegalLinks.states";

it("opens each page on the website", async () => {
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  await render(
    <ThemeProvider scheme="light">
      <LegalLinks {...legalLinksStates.links} />
    </ThemeProvider>,
  );
  const user = userEvent.setup();
  for (const link of screen.getAllByRole("link")) {
    await user.press(link);
  }
  expect(open.mock.calls).toEqual([
    ["https://flump.io/privacy?app=1"],
    ["https://flump.io/terms?app=1"],
  ]);
  open.mockRestore();
});
