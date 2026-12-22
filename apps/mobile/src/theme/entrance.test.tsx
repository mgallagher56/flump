import { act, fireEvent, screen } from "@testing-library/react-native";
import { Animated } from "react-native";
import { Button } from "../components/Button/Button";
import {
  animateOnJsDriver,
  phoneReducesMotion,
  renderInMotion,
  styleNow,
  transformNow,
} from "../testing/motion";
import { resetPlayed, useEntrance, useFill } from "./entrance";
import { useMotionPreference } from "./MotionProvider/MotionProvider";

let mockFocused = true;
jest.mock("../navigation/screenFocus", () => ({ useScreenFocused: () => mockFocused }));

const LINEAR = [0, 0, 1, 1] as const;

function Arriving({ once }: { once?: string }) {
  const progress = useEntrance({ duration: 200, easing: LINEAR, once });
  return <Animated.View style={{ opacity: progress }} testID="arriving" />;
}

function Filling({ share }: { share: number }) {
  const fill = useFill(share);
  return <Animated.View style={{ transform: [{ scaleX: fill }] }} testID="filling" />;
}

const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const scale = () => transformNow("filling", "scaleX");

/** Turns the person's Reduce motion choice on and off. */
function MotionSwitch() {
  const { chosen, setChosen } = useMotionPreference();
  return <Button label="Motion" testID="motion" onPress={() => setChosen(!chosen)} />;
}
const fillingPage = (share: number) => (
  <>
    <Filling share={share} />
    <MotionSwitch />
  </>
);
const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));

let timing: ReturnType<typeof animateOnJsDriver>;
/**
 * The phone's own driver says where a stopped animation had got to, after the stop, and React
 * Native writes that to the value. Jest has no such driver, so this writes it.
 */
const stopReports = (reached: number) =>
  act(async () => {
    for (const [value] of timing.mock.calls) {
      if (value instanceof Animated.Value) {
        value.setValue(reached);
      }
    }
  });

beforeEach(() => {
  jest.useFakeTimers();
  mockFocused = true;
  resetPlayed();
  phoneReducesMotion(false);
  timing = animateOnJsDriver();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("useEntrance", () => {
  it("goes from 0 to 1 over its duration", async () => {
    await renderInMotion(<Arriving />);
    expect(styleNow("arriving").opacity).toBe(0);
    await wait(250);
    expect(styleNow("arriving").opacity).toBe(1);
  });

  it("is finished from the start when the phone asks for reduced motion", async () => {
    phoneReducesMotion(true);
    await renderInMotion(<Arriving />);
    expect(styleNow("arriving").opacity).toBe(1);
  });

  it("plays once per visit under a name, and again for another name", async () => {
    const { redraw } = await renderInMotion(<Arriving once="a" key="1" />);
    expect(styleNow("arriving").opacity).toBe(0);
    await redraw(<Arriving once="a" key="2" />);
    expect(styleNow("arriving").opacity).toBe(1);
    await redraw(<Arriving once="b" key="3" />);
    expect(styleNow("arriving").opacity).toBe(0);
  });

  it("is finished at once when motion is turned off part-way, whatever the driver reports after", async () => {
    await renderInMotion(
      <>
        <Arriving />
        <Filling share={1} />
        <MotionSwitch />
      </>,
    );
    await wait(100);
    expect(styleNow("arriving").opacity).toBeLessThan(1);
    await press("motion");
    expect(styleNow("arriving").opacity).toBe(1);
    await stopReports(0.4);
    expect(styleNow("arriving").opacity).toBe(1);
    // Allowed again, it is not played a second time.
    await press("motion");
    expect(styleNow("arriving").opacity).toBe(1);
  });

  it("waits for its page to be in front", async () => {
    mockFocused = false;
    const { redraw } = await renderInMotion(<Arriving once="a" />);
    await wait(500);
    expect(styleNow("arriving").opacity).toBe(0);
    mockFocused = true;
    await redraw(<Arriving once="a" />);
    await wait(250);
    expect(styleNow("arriving").opacity).toBe(1);
  });
});

describe("useFill", () => {
  it("is still on first view and fills to a new share over slow (320 ms)", async () => {
    const { redraw } = await renderInMotion(<Filling share={0.2} />);
    expect(scale()).toBe(0.2);
    await redraw(<Filling share={0.6} />);
    expect(scale()).toBe(0.2);
    await wait(160);
    expect(scale()).toBeGreaterThan(0.2);
    expect(scale()).toBeLessThan(0.6);
    await wait(200);
    expect(scale()).toBe(0.6);
  });

  it("shows the new share at once with reduced motion", async () => {
    phoneReducesMotion(true);
    const { redraw } = await renderInMotion(<Filling share={0.2} />);
    await redraw(<Filling share={0.6} />);
    expect(scale()).toBe(0.6);
  });

  it("shows the new share at once when motion is turned off part-way", async () => {
    const { redraw } = await renderInMotion(fillingPage(0.2));
    await redraw(fillingPage(0.6));
    await wait(100);
    expect(scale()).toBeLessThan(0.6);
    await press("motion");
    await stopReports(0.4);
    expect(scale()).toBe(0.6);
    await press("motion");
    expect(scale()).toBe(0.6);
  });

  it("keeps a change made behind another page until the person is back", async () => {
    const { redraw } = await renderInMotion(<Filling share={0.2} />);
    mockFocused = false;
    await redraw(<Filling share={0.6} />);
    await wait(500);
    expect(scale()).toBe(0.2);
    mockFocused = true;
    await redraw(<Filling share={0.6} />);
    await wait(350);
    expect(scale()).toBe(0.6);
  });
});
