import { screen, userEvent } from "@testing-library/react-native";
import { Share } from "react-native";
import { SAM } from "../../data/businessTestData";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { BusinessInvite } from "./BusinessInvite";
import { businessInviteStates as states } from "./BusinessInvite.states";

describe("BusinessInvite", () => {
  it("makes the person's link, then passes it on and can cancel it", async () => {
    const send = jest.fn();
    const share = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: "sharedAction", activityType: undefined });
    const user = userEvent.setup();
    await renderWithSession(
      <BusinessInvite {...states.start} writes={{ ...states.start.writes, send }} />,
      fakeApp(),
    );
    await user.press(screen.getByRole("button", { name: "Make a link" }));
    expect(send).toHaveBeenLastCalledWith({ kind: "make", personId: SAM });
    await screen.rerender(
      <BusinessInvite {...states.linkMade} writes={{ ...states.linkMade.writes, send }} />,
    );
    await user.press(screen.getByRole("button", { name: "Share link" }));
    expect(share).toHaveBeenCalledWith({
      message: `https://app.example/business/join/${"p".repeat(43)}`,
    });
    await user.press(screen.getByRole("button", { name: "Cancel link" }));
    expect(send).toHaveBeenLastCalledWith({ kind: "cancel", personId: SAM });
  });

  it("stops showing a link that was replaced somewhere else, and offers a new one", async () => {
    const { person } = states.linkOpen;
    await renderWithSession(
      <BusinessInvite
        {...states.linkMade}
        person={{ ...person, invitedUntil: "2026-12-30T09:00:00.000Z" }}
      />,
      fakeApp(),
    );
    expect(screen.queryByRole("button", { name: "Share link" })).toBeNull();
    expect(screen.getByRole("button", { name: "Make a new link" })).toBeOnTheScreen();
    expect(screen.getByText(/stops working on 30 Dec/)).toBeOnTheScreen();
  });

  it("asks for a sign-in that is too old, and says what to press after it", async () => {
    await renderWithSession(<BusinessInvite {...states.signInAgain} />, fakeApp());
    await userEvent.setup().press(screen.getByRole("button", { name: "Sign in again" }));
    expect(
      await screen.findByText('You signed in again. Select "Make a link" to finish.'),
    ).toBeOnTheScreen();
  });

  it.each(Object.entries(states))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<BusinessInvite {...props} />);
  });
});
