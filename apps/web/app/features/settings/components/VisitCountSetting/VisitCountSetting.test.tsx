import { setVisitCountingOff, VISIT_COUNTING_STORAGE_KEY } from "@repo/ui/analytics";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  VISIT_COUNT_SWITCH_BROWSER,
  VISIT_COUNT_SWITCH_LABEL,
  VISIT_COUNT_SWITCH_OFF,
  VISIT_COUNT_SWITCH_ON,
  VisitCountSetting,
} from "./VisitCountSetting";

vi.mock("react-router", () => ({
  useRouteLoaderData: () => ({ marketingUrl: "https://flump.example" }),
}));

const control = () => screen.getByRole("switch", { name: VISIT_COUNT_SWITCH_LABEL });
const checked = () => {
  const input = control();
  return input instanceof HTMLInputElement && input.checked;
};

describe("<VisitCountSetting />", () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, "doNotTrack");
    Reflect.deleteProperty(navigator, "globalPrivacyControl");
    window.localStorage.clear();
  });

  it("is on by default, says so and stores nothing", () => {
    render(<VisitCountSetting />);
    expect(checked()).toBe(true);
    expect(screen.getByText(VISIT_COUNT_SWITCH_ON)).toBeDefined();
    expect(window.localStorage.getItem(VISIT_COUNTING_STORAGE_KEY)).toBeNull();
  });

  it("switching off stores Umami's opt-out key, and on removes it", () => {
    render(<VisitCountSetting />);
    fireEvent.click(control());
    expect(checked()).toBe(false);
    expect(window.localStorage.getItem("umami.disabled")).toBe("1");
    expect(screen.getByText(VISIT_COUNT_SWITCH_OFF)).toBeDefined();
    fireEvent.click(control());
    expect(checked()).toBe(true);
    expect(window.localStorage.getItem("umami.disabled")).toBeNull();
  });

  it("follows a choice made elsewhere", () => {
    render(<VisitCountSetting />);
    act(() => setVisitCountingOff(true));
    expect(checked()).toBe(false);
  });

  it("names its status line as the switch's description", () => {
    render(<VisitCountSetting />);
    const statusId = screen.getByText(VISIT_COUNT_SWITCH_ON).id;
    expect(statusId).toBe("visit-count-status");
    expect(control().getAttribute("aria-describedby")?.split(" ")).toContain(statusId);
  });

  it.each([
    ["Do Not Track", "doNotTrack", "1"],
    ["Global Privacy Control", "globalPrivacyControl", true],
  ])(
    "under %s shows off and disabled, and says the browser setting stops counting",
    (_n, key, value) => {
      Object.defineProperty(navigator, key, { value, configurable: true });
      render(<VisitCountSetting />);
      expect(checked()).toBe(false);
      expect(control().hasAttribute("disabled")).toBe(true);
      expect(screen.getByText(VISIT_COUNT_SWITCH_BROWSER)).toBeDefined();
      expect(window.localStorage.getItem(VISIT_COUNTING_STORAGE_KEY)).toBeNull();
    },
  );

  it("pairs id and data-testid on the wrapper and the switch", () => {
    render(<VisitCountSetting />);
    const wrapper = screen.getByTestId("visit-count-setting");
    expect(wrapper.getAttribute("data-testid")).toBe("visit-count-setting");
    expect(control().id).toBe("visit-count-switch");
    expect(control().getAttribute("data-testid")).toBe("visit-count-switch");
  });

  it("links to the cookies page's section on counting visits", () => {
    render(<VisitCountSetting />);
    expect(
      screen.getByRole("link", { name: "How counting visits works" }).getAttribute("href"),
    ).toBe("https://flump.example/cookies#counting-visits");
  });
});
