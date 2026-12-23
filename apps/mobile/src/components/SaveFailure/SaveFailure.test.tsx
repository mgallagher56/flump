import { SAVE } from "@flump/copy/settings";
import { light } from "@flump/tokens/native";
import { render, screen } from "@testing-library/react-native";
import { NotificationFeedbackType, notificationAsync } from "expo-haptics";
import { AccessibilityInfo } from "react-native";
import { ShowInPage } from "../../navigation/showInPage";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SaveFailure } from "./SaveFailure";
import { saveFailureStates } from "./SaveFailure.states";

const showInPage = jest.fn();

const ui = (message: string | null) => (
  <ThemeProvider scheme="light">
    <ShowInPage.Provider value={showInPage}>
      <SaveFailure message={message} testID="failure" />
    </ShowInPage.Provider>
  </ThemeProvider>
);

describe("SaveFailure", () => {
  let announce: jest.SpyInstance;
  beforeEach(() => {
    showInPage.mockClear();
    jest.mocked(notificationAsync).mockClear();
    announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
  });
  afterEach(() => announce.mockRestore());

  it("shows, says and moves nothing without a message", async () => {
    await render(ui(null));
    expect(screen.queryByTestId("failure")).toBeNull();
    expect(announce).not.toHaveBeenCalled();
    expect(showInPage).not.toHaveBeenCalled();
  });

  it("when it appears is brought into view, read out once and gives the error tap", async () => {
    const view = await render(ui(null));
    await view.rerender(ui(SAVE.failed));
    await view.rerender(ui(SAVE.failed));
    const line = screen.getByTestId("failure");
    expect(line).toHaveTextContent(SAVE.failed);
    expect(textStyle(line.props.style).color).toBe(light.colors["status.danger.text"]);
    // Announced, not a live region: Android would otherwise say it twice.
    expect(line.props.accessibilityLiveRegion).toBeUndefined();
    expect(announce.mock.calls).toEqual([[SAVE.failed]]);
    expect(showInPage).toHaveBeenCalledTimes(1);
    expect(notificationAsync).toHaveBeenCalledWith(NotificationFeedbackType.Error);
  });

  it("the same failure again, after the next save cleared it, is shown and read again", async () => {
    const view = await render(ui(SAVE.failed));
    await view.rerender(ui(null));
    await view.rerender(ui(SAVE.failed));
    expect(announce).toHaveBeenCalledTimes(2);
    expect(showInPage).toHaveBeenCalledTimes(2);
  });

  it.each(Object.entries(saveFailureStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<SaveFailure {...props} />);
  });
});
