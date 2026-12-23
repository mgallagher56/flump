import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SharedGroupOffer } from "./SharedGroupOffer";
import type { SharedGroupOfferProps } from "./SharedGroupOffer";
import { sharedGroupOfferStates as states } from "./SharedGroupOffer.states";

const show = (props: SharedGroupOfferProps) =>
  render(
    <ThemeProvider scheme="light">
      <SharedGroupOffer {...props} />
    </ThemeProvider>,
  );

const guest = () => ({
  onCreateAccount: jest.fn(),
  onSignIn: jest.fn(),
  onOpenCalculators: jest.fn(),
});

describe("SharedGroupOffer", () => {
  it("offers an account, says what one adds here and elsewhere, and leads to the calculators", async () => {
    const way = guest();
    await show({ ...states.account, ...way });
    expect(screen.getByRole("header", { name: "Add your own costs" })).toBeOnTheScreen();
    expect(screen.getByText("Start a group of your own")).toBeOnTheScreen();
    expect(screen.getByText("Plan a monthly budget and see what is left")).toBeOnTheScreen();
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Get started" }));
    expect(way.onCreateAccount).toHaveBeenCalledTimes(1);
    expect(way.onSignIn).not.toHaveBeenCalled();
    await user.press(screen.getByRole("button", { name: "Sign in" }));
    expect(way.onSignIn).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole("button", { name: "Use calculators" }));
    expect(way.onOpenCalculators).toHaveBeenCalledTimes(1);
  });

  it("promises no group expenses while the area is not open to everyone", async () => {
    await show({ ...states.groupsClosed, ...guest() });
    expect(screen.getByRole("header", { name: "What else Flump does" })).toBeOnTheScreen();
    expect(screen.queryByText(/costs|group/i)).toBeNull();
    expect(screen.getByRole("button", { name: "Get started" })).toBeOnTheScreen();
  });

  it("says why the last sign-in did not finish, and holds still while one is open", async () => {
    await show({ ...states.account, pending: true, error: "Sign-in did not finish. Try again." });
    expect(screen.getByText("Sign-in did not finish. Try again.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Use calculators" })).toBeDisabled();
  });

  it("signed in, joins as the chosen name, and says why that was refused", async () => {
    const onJoin = jest.fn();
    await show({ ...states.joinRefused, onJoin });
    expect(screen.getByText(/^Join as Sam /)).toBeOnTheScreen();
    expect(screen.getByText(/already has that name/)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Use calculators" })).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Join this group" }));
    expect(onJoin).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(states))("holds at 200%% text: %s", async (_, props) => {
    await expectHoldsAtDoubleText(<SharedGroupOffer {...props} />);
  });
});
