import { screen, userEvent } from "@testing-library/react-native";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { BusinessConfirm } from "./BusinessConfirm";
import { businessConfirmStates as states } from "./BusinessConfirm.states";

describe("BusinessConfirm", () => {
  it("asks before it goes on", async () => {
    const onConfirm = jest.fn();
    await renderWithSession(
      <BusinessConfirm {...states.handOver} onConfirm={onConfirm} />,
      fakeApp(),
    );
    expect(screen.getByRole("header")).toHaveTextContent("Hand the business over to Priya?");
    await userEvent.setup().press(screen.getByRole("button", { name: "Hand over" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("needs the phrase typed when what goes cannot be put back", async () => {
    const onConfirm = jest.fn();
    const user = userEvent.setup();
    await renderWithSession(<BusinessConfirm {...states.close} onConfirm={onConfirm} />, fakeApp());
    const close = screen.getByRole("button", { name: "Close the business" });
    await user.press(close);
    expect(onConfirm).not.toHaveBeenCalled();
    await user.type(screen.getByTestId("business-close-phrase-field"), "close");
    await user.press(close);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("asks for a sign-in that is too old, and says what to press after it", async () => {
    await renderWithSession(<BusinessConfirm {...states.signInAgain} />, fakeApp());
    await userEvent.setup().press(screen.getByRole("button", { name: "Sign in again" }));
    expect(
      await screen.findByText('You signed in again. Select "Hand over" to finish.'),
    ).toBeOnTheScreen();
  });

  it.each(Object.entries(states))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<BusinessConfirm {...props} />);
  });
});
