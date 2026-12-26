import { screen, userEvent } from "@testing-library/react-native";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { BusinessJoin } from "./BusinessJoin";
import { businessJoinStates as states } from "./BusinessJoin.states";

describe("BusinessJoin", () => {
  it("checks a pasted link, then says whose business it is before joining", async () => {
    const send = jest.fn();
    const user = userEvent.setup();
    await renderWithSession(
      <BusinessJoin {...states.paste} writes={{ ...states.paste.writes, send }} />,
      fakeApp(),
    );
    expect(screen.getByRole("button", { name: "Check link" })).toBeDisabled();
    await user.type(screen.getByTestId("business-join-link"), "a link");
    await user.press(screen.getByRole("button", { name: "Check link" }));
    expect(send).toHaveBeenLastCalledWith({ kind: "check", pasted: "a link" });
    await screen.rerender(
      <BusinessJoin {...states.ready} writes={{ ...states.ready.writes, send }} />,
    );
    expect(screen.getByText("Alex has invited you to join Acme Ltd.")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Join the business" }));
    expect(send).toHaveBeenLastCalledWith({ kind: "accept", token: "p".repeat(43) });
    await screen.rerender(
      <BusinessJoin {...states.ready} writes={{ ...states.paste.writes, running: "accept" }} />,
    );
    expect(screen.getByText("Alex has invited you to join Acme Ltd.")).toBeOnTheScreen();
  });

  it.each(Object.entries(states))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<BusinessJoin {...props} />);
  });
});
