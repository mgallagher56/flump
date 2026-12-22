import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SplitShareForm } from "./SplitShareForm";
import type { SplitShareFormProps } from "./SplitShareForm";
import { splitShareFormStates as states } from "./SplitShareForm.states";

const f = (name: string) => `split-share-form-${name}`;

async function show(props: SplitShareFormProps) {
  await render(
    <ThemeProvider scheme="light">
      <SplitShareForm {...props} />
    </ThemeProvider>,
  );
  return userEvent.setup();
}

describe("SplitShareForm", () => {
  it("with no link, offers to make one and nothing else", async () => {
    const onMake = jest.fn();
    const user = await show({ ...states.none, onMake });
    await user.press(screen.getByRole("button", { name: "Make a link" }));
    expect(onMake).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId(f("send"))).toBeNull();
    expect(screen.queryByTestId(f("turn-off"))).toBeNull();
  });

  it("with a link, sends it, copies it and offers to turn it off", async () => {
    const [onSend, onTurnOff] = [jest.fn(), jest.fn()];
    const onCopy = jest.fn().mockResolvedValue(true);
    const user = await show({ ...states.on, onSend, onCopy, onTurnOff });
    expect(screen.getByText(states.on.link)).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Send it" }));
    await user.press(screen.getByRole("button", { name: "Copy link" }));
    await user.press(screen.getByRole("button", { name: "Turn off the link" }));
    expect(onSend).toHaveBeenCalledWith(states.on.link);
    expect(onCopy).toHaveBeenCalledWith(states.on.link);
    expect(onTurnOff).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId(f("make"))).toBeNull();
    expect(screen.queryByTestId(f("copy-failed"))).toBeNull();
  });

  it("says when the link could not be copied, and stops saying so once it is", async () => {
    const onCopy = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const user = await show({ ...states.on, onCopy });
    await user.press(screen.getByTestId(f("copy")));
    expect(await screen.findByTestId(f("copy-failed"))).toBeOnTheScreen();
    await user.press(screen.getByTestId(f("copy")));
    expect(screen.queryByTestId(f("copy-failed"))).toBeNull();
  });

  it("never offers to make a link before it knows whether there is one", async () => {
    await show(states.loading);
    expect(screen.getByTestId(f("loading"))).toBeOnTheScreen();
    expect(screen.queryByTestId(f("make"))).toBeNull();
  });

  it("tries again when it could not find out", async () => {
    const onTryAgain = jest.fn();
    const user = await show({ ...states["could not load"], onTryAgain });
    expect(screen.queryByTestId(f("make"))).toBeNull();
    await user.press(screen.getByTestId(f("try-again")));
    expect(onTryAgain).toHaveBeenCalledTimes(1);
  });

  it("offline, the link can be passed on but not turned off", async () => {
    await show(states.offline);
    expect(screen.getByTestId(f("send"))).toBeEnabled();
    expect(screen.getByTestId(f("copy"))).toBeEnabled();
    expect(screen.getByTestId(f("turn-off"))).toBeDisabled();
  });

  it.each(Object.entries(states))("holds at 200%% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<SplitShareForm {...props} />);
  });
});
