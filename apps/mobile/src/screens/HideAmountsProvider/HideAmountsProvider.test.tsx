import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { act, screen, userEvent } from "@testing-library/react-native";
import { createHideAmounts } from "../../auth/hideAmounts";
import { createScreenCaptureGuard } from "../../auth/screenCaptureGuard";
import type { SecureStoreLike } from "../../auth/tokenStore";
import { Money } from "../../components/Money/Money";
import { Text } from "../../components/Text/Text";
import { LOADING_LABEL } from "../../copy/auth";
import { HIDE_AMOUNTS_KEY } from "../../device/storageKeys";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import {
  HideAmountsContext,
  useHideAmountsChoice,
  useHideAmountsHere,
} from "../../theme/hideAmounts";
import { HideAmountsProvider } from "./HideAmountsProvider";

/** Until the read starts, there is nothing to answer. */
const unanswered = (_value: string | null): void => undefined;

/** A secure store whose read answers only when the test says so. */
function slowStore(flag: string | null) {
  let answer = unanswered;
  const values = new Map<string, string>(flag === null ? [] : [[HIDE_AMOUNTS_KEY, flag]]);
  const store: SecureStoreLike = {
    getItemAsync: jest.fn(
      () =>
        new Promise<string | null>((resolve) => {
          answer = resolve;
        }),
    ),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      values.delete(key);
    }),
  };
  return { store, values, answer: (value: string | null) => answer(value) };
}

/** Stands in for Home: hides where the choice says so, and offers the switch. */
function Figures() {
  const here = useHideAmountsHere();
  const choice = useHideAmountsChoice();
  return (
    <HideAmountsContext.Provider value={here}>
      <Money value={52_100} testID="figure" />
      <Text testID="switch" onPress={() => choice?.setOn(!choice.on)}>
        {choice?.on ? "on" : "off"}
      </Text>
    </HideAmountsContext.Provider>
  );
}

function setUp(flag: string | null) {
  const slow = slowStore(flag);
  const capture = { prevent: jest.fn(async () => {}), allow: jest.fn(async () => {}) };
  const guard = createScreenCaptureGuard(capture);
  const hideAmounts = createHideAmounts({ store: slow.store, accessible: 0, screenCapture: guard });
  const app = fakeApp(undefined, { hideAmounts, screenCaptureGuard: guard });
  return { ...slow, guard, hideAmounts, app };
}

describe("HideAmountsProvider (E12 S18 rulings 2 and 3)", () => {
  beforeEach(() => jest.useRealTimers());

  it("draws no figure until the flag is read, then hides with it on", async () => {
    const h = setUp("on");
    await renderWithSession(
      <HideAmountsProvider>
        <Figures />
      </HideAmountsProvider>,
      h.app,
    );
    // Still reading: the loading state, and no figure to flash.
    expect(screen.queryByTestId("figure")).toBeNull();
    expect(screen.getByLabelText(LOADING_LABEL)).toBeOnTheScreen();
    await act(async () => h.answer("on"));
    expect(screen.getByTestId("figure")).toHaveTextContent(HIDE_AMOUNTS.mask);
    expect(h.guard.held().has("hideAmounts")).toBe(true);
  });

  it("with no flag: figures show; the switch hides them at once and stores on", async () => {
    const h = setUp(null);
    await renderWithSession(
      <HideAmountsProvider>
        <Figures />
      </HideAmountsProvider>,
      h.app,
    );
    await act(async () => h.answer(null));
    expect(screen.getByTestId("figure")).toHaveTextContent("£52,100");
    await userEvent.setup().press(screen.getByTestId("switch"));
    expect(screen.getByTestId("figure")).toHaveTextContent(HIDE_AMOUNTS.mask);
    expect(h.values.get(HIDE_AMOUNTS_KEY)).toBe("on");
    expect(h.guard.held().has("hideAmounts")).toBe(true);
    await userEvent.setup().press(screen.getByTestId("switch"));
    expect(screen.getByTestId("figure")).toHaveTextContent("£52,100");
    expect(h.values.has(HIDE_AMOUNTS_KEY)).toBe(false);
    expect(h.guard.held().has("hideAmounts")).toBe(false);
  });

  it("signing out (the device wipe) turns it off", async () => {
    const h = setUp("on");
    await renderWithSession(
      <HideAmountsProvider>
        <Figures />
      </HideAmountsProvider>,
      h.app,
    );
    await act(async () => h.answer("on"));
    await act(async () => h.hideAmounts.clear());
    expect(screen.getByTestId("figure")).toHaveTextContent("£52,100");
    expect(h.values.has(HIDE_AMOUNTS_KEY)).toBe(false);
  });

  it("outside it no choice exists, so nothing is hidden", async () => {
    await renderWithSession(<Figures />, fakeApp());
    expect(screen.getByTestId("figure")).toHaveTextContent("£52,100");
    expect(screen.getByTestId("switch")).toHaveTextContent("off");
  });
});
