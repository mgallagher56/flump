import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { CheckInRow, checkInLine, monthName } from "./CheckInRow";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const renderRow = (props: Parameters<typeof CheckInRow>[0]) =>
  render(
    <MemoryRouter>
      <CheckInRow {...props} />
    </MemoryRouter>,
  );

const mockMedia = (fineHover: boolean, reduced = false) => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: query.includes("prefers-reduced-motion")
        ? reduced
        : query.includes("hover: hover") && query.includes("pointer: fine")
          ? fineHover
          : false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  });
};

const BOX = {
  left: 100,
  top: 200,
  width: 200,
  height: 100,
  right: 300,
  bottom: 300,
  x: 100,
  y: 200,
};

describe("CheckInRow", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("data-motion");
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  });

  afterEach(() => {
    document.documentElement.removeAttribute("data-motion");
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  it("says in one line when the last check-in was, with one button", () => {
    renderRow({ currentMonth: "2026-11", lastCheckInMonth: "2026-10" });
    const row = screen.getByTestId("monthly-check-in-card");
    expect(screen.getByRole("heading", { name: "Monthly check-in" })).toBeTruthy();
    expect(screen.getByText("Last check-in: October 2026")).toBeTruthy();
    expect(row.querySelectorAll("p")).toHaveLength(1);
    const link = screen.getByRole("link", { name: "Start monthly check-in" });
    expect(link.getAttribute("href")).toBe("/app/accounts/history?checkIn=1");
    expect(row.textContent).not.toMatch(/overdue|streak|missed|£/i);
  });

  it("offers Continue check-in when part done (Rule B17)", () => {
    renderRow({ currentMonth: "2026-11", lastCheckInMonth: "2026-10", partDone: true });
    expect(screen.getByRole("link", { name: "Continue check-in" })).toBeTruthy();
  });

  it("offers to start check-in when there has never been one", () => {
    renderRow({ currentMonth: "2026-11", lastCheckInMonth: null });
    expect(screen.getByText("No monthly check-in yet")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Start monthly check-in" })).toBeTruthy();
  });

  it("shows, naming the month, when the last check-in could not be read (CH-3)", () => {
    renderRow({ currentMonth: "2026-11", lastCheckInMonth: undefined, today: "2026-11-02" });
    expect(screen.getByText("Record your November balances")).toBeTruthy();
  });

  it("waits for the saved check-in day, and shows at once if last month was missed", () => {
    const before = renderRow({
      currentMonth: "2026-11",
      lastCheckInMonth: "2026-10",
      checkInDay: 28,
      today: "2026-11-05",
    });
    expect(before.container.innerHTML).toBe("");
    before.unmount();
    const onDay = renderRow({
      currentMonth: "2026-11",
      lastCheckInMonth: "2026-10",
      checkInDay: 28,
      today: "2026-11-28",
    });
    expect(screen.getByText(/^Last check-in:/)).toBeTruthy();
    onDay.unmount();
    renderRow({
      currentMonth: "2026-11",
      lastCheckInMonth: "2026-09",
      checkInDay: 28,
      today: "2026-11-05",
    });
    expect(screen.getByText(/^Last check-in:/)).toBeTruthy();
  });

  it("draws nothing once this month's check-in is done", () => {
    const { container } = renderRow({ currentMonth: "2026-11", lastCheckInMonth: "2026-11" });
    expect(container.innerHTML).toBe("");
  });

  it("names the month in en-GB from the data", () => {
    expect(monthName("2027-01")).toBe("January");
    expect(monthName("not-a-month")).toBe("not-a-month");
    expect(checkInLine({ currentMonth: "2026-03", lastCheckInMonth: "2026-01" })).toBe(
      "Last check-in: January 2026",
    );
  });

  it("uses surface.card and standard grain with fine-pointer light, cleared on leave", () => {
    mockMedia(true, false);
    renderRow({ currentMonth: "2026-11", lastCheckInMonth: "2026-10" });
    const row = screen.getByTestId("monthly-check-in-card");
    expect(row.getAttribute("data-grain")).toBe("standard");
    expect(row.getAttribute("data-pointer-light")).toBe("");
    expect(row.className).toContain("bdr_panel");
    expect(row.className).toContain("bx-sh_depth");
    expect(row.className).toContain("highContrast:bg-i_none");

    row.getBoundingClientRect = () => BOX as DOMRect;
    fireEvent(
      row,
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: 250,
        clientY: 250,
      }),
    );
    act(() => vi.advanceTimersByTime(16));
    expect(row.dataset.pointerLit).toBe("true");
    expect(row.style.getPropertyValue("--light-x")).toBe("75%");
    expect(row.style.getPropertyValue("--light-y")).toBe("50%");

    fireEvent(row, new PointerEvent("pointerleave", { bubbles: true, pointerType: "mouse" }));
    expect(row.dataset.pointerLit).toBeUndefined();
    expect(row.style.getPropertyValue("--light-x")).toBe("");
  });

  it("ignores touch/coarse pointers and reduced motion", () => {
    mockMedia(false, false);
    const coarseRender = renderRow({ currentMonth: "2026-11", lastCheckInMonth: "2026-10" });
    const coarseRow = screen.getByTestId("monthly-check-in-card");
    coarseRow.getBoundingClientRect = () => BOX as DOMRect;
    fireEvent(
      coarseRow,
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: 200,
        clientY: 250,
      }),
    );
    act(() => vi.advanceTimersByTime(16));
    expect(coarseRow.dataset.pointerLit).toBeUndefined();
    coarseRender.unmount();

    mockMedia(true, true);
    renderRow({ currentMonth: "2026-11", lastCheckInMonth: "2026-10" });
    const reducedRow = screen.getByTestId("monthly-check-in-card");
    reducedRow.getBoundingClientRect = () => BOX as DOMRect;
    fireEvent(
      reducedRow,
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: 200,
        clientY: 250,
      }),
    );
    act(() => vi.advanceTimersByTime(16));
    expect(reducedRow.dataset.pointerLit).toBeUndefined();
  });
});
