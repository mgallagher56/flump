import { VISIT_COUNTING_STORAGE_KEY, setVisitCountingOff } from "@repo/ui/analytics";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  VISIT_COUNT_BROWSER,
  VISIT_COUNT_LABEL,
  VISIT_COUNT_OFF,
  VISIT_COUNT_ON,
  VisitCountToggle,
} from "./VisitCountToggle";

const button = () => screen.getByRole("button", { name: VISIT_COUNT_LABEL });

describe("VisitCountToggle", () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, "globalPrivacyControl");
    window.localStorage.clear();
  });

  it("is not pressed by default, says visits are counted and stores nothing", () => {
    render(<VisitCountToggle />);
    expect(button().getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText(VISIT_COUNT_ON)).toBeDefined();
    expect(window.localStorage.getItem(VISIT_COUNTING_STORAGE_KEY)).toBeNull();
  });

  it("pressing it records the choice in Umami's key, and pressing again removes it", () => {
    render(<VisitCountToggle />);
    fireEvent.click(button());
    expect(button().getAttribute("aria-pressed")).toBe("true");
    expect(window.localStorage.getItem("umami.disabled")).toBe("1");
    expect(screen.getByText(VISIT_COUNT_OFF)).toBeDefined();
    expect(button().getAttribute("aria-describedby")).toBe(
      screen.getByText(VISIT_COUNT_OFF).getAttribute("id"),
    );

    fireEvent.click(button());
    expect(button().getAttribute("aria-pressed")).toBe("false");
    expect(window.localStorage.getItem("umami.disabled")).toBeNull();
    expect(screen.getByText(VISIT_COUNT_ON)).toBeDefined();
  });

  it("shows a choice made elsewhere on the page", () => {
    render(<VisitCountToggle />);
    act(() => setVisitCountingOff(true));
    expect(button().getAttribute("aria-pressed")).toBe("true");
  });

  it("says when the browser's own setting already stops counting", () => {
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true, configurable: true });
    render(<VisitCountToggle />);
    expect(screen.getByText(VISIT_COUNT_BROWSER)).toBeDefined();
    expect(screen.queryByText(VISIT_COUNT_ON)).toBeNull();
  });

  it("pairs id and data-testid on its wrapper", () => {
    render(<VisitCountToggle />);
    expect(screen.getByTestId("visit-count-toggle").id).toBe("visit-count-toggle");
  });
});
