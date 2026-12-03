import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { appLookRule } from "@repo/ui/testing/app-look";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

const BOX: DOMRect = {
  left: 100,
  top: 200,
  width: 200,
  height: 100,
  right: 300,
  bottom: 300,
  x: 100,
  y: 200,
  toJSON: () => ({}),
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

  it("uses app-look card attributes with standard grain, no overlay lift, and tracks fine-pointer light", () => {
    mockMedia(true, false);
    renderRow({ currentMonth: "2026-11", lastCheckInMonth: "2026-10" });
    const row = screen.getByTestId("monthly-check-in-card");
    expect(row.getAttribute("data-card")).toBe("");
    expect(row.getAttribute("data-grain")).toBe("standard");
    expect(row.getAttribute("data-material")).toBe("plain");
    expect(row.getAttribute("data-elevation")).toBe("resting");
    expect(row.getAttribute("data-radius")).toBe("card");
    expect(row.getAttribute("data-surface")).toBeNull();
    expect(row.getAttribute("data-pointer-light")).toBe("");

    expect(
      appLookRule(
        ':is(div, section, article, aside, li)[data-card]:where([data-grain="standard"][data-material="plain"]) {',
      )["background-image"],
    ).toBe("var(--grain-standard, none), var(--gradients-sheen)");
    expect(row.className).toContain("bg-c_surface.card");
    expect(row.className).not.toContain("bdr_card");
    expect(row.className).not.toContain("bx-sh_card");
    expect(row.className).not.toContain("--colors-text-secondary");
    expect(row.className).toMatch(/forced-colors:_none/);
    expect(row.className).toContain("highContrast:[&[data-card]]:bg-i_none");
    expect(row.className).toContain("highContrast:[&[data-card]]:bx-sh_none");
    expect(row.className).toContain("[@media_print]:[&[data-card]]:bg-i_none");
    expect(row.className).toContain("before:highContrast:d_none");

    row.getBoundingClientRect = () => BOX;
    fireEvent(
      row,
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: 250,
        clientY: 250,
      }),
    );
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(row.dataset.pointerLit).toBe("true");
    expect(row.style.getPropertyValue("--light-x")).toBe("75%");
    expect(row.style.getPropertyValue("--light-y")).toBe("50%");

    fireEvent(row, new PointerEvent("pointerleave", { bubbles: true, pointerType: "mouse" }));
    expect(row.dataset.pointerLit).toBeUndefined();
    expect(row.style.getPropertyValue("--light-x")).toBe("");
  });

  it("shows the still top-centre focus light when keyboard-focused without a pointer", async () => {
    mockMedia(false, true);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRow({ currentMonth: "2026-11", lastCheckInMonth: "2026-10" });
    const row = screen.getByTestId("monthly-check-in-card");
    const link = screen.getByRole("link", { name: "Start monthly check-in" });

    await user.tab();
    expect(document.activeElement).toBe(link);
    expect(row.dataset.pointerLit).toBeUndefined();
    expect(row.className).toContain("--light-x_50%");
    expect(row.className).toContain("--light-y_0%");
    expect(row.className).toContain(
      "[@media_screen_and_(forced-colors:_none)]:[&:has(:focus-visible)]:before:op_1",
    );
    expect(row.matches(":has(:focus)")).toBe(true);
    expect(link.matches(":focus-visible")).toBe(true);
    expect(row.matches(":has(:focus-visible)")).toBe(true);
  });

  it("emits forced-colours and print resets alongside forced-colors: none gating in generated CSS", () => {
    const webRoot = path.resolve(__dirname, "../../../../..");
    const outDir = path.join(webRoot, "node_modules/.cache/flump-css-test");
    const outFile = path.join(outDir, "check-in-row.css");
    mkdirSync(outDir, { recursive: true });
    let css = "";
    try {
      execFileSync(
        path.join(webRoot, "node_modules/.bin/panda"),
        [
          "cssgen",
          "--minimal",
          "--include=app/features/dashboard/components/CheckInRow/CheckInRow.styles.ts",
          `--outfile=${outFile}`,
        ],
        { cwd: webRoot, stdio: "pipe" },
      );
      css = readFileSync(outFile, "utf8").replaceAll(/\s+/g, " ");
    } finally {
      rmSync(outFile, { force: true });
    }
    expect(css).toContain("@media (forced-colors: active)");
    expect(css).toContain("[data-card] { background-image: none; }");
    expect(css).toContain("[data-card] { box-shadow: none; }");
    expect(css).toContain("::before { background-image: none; }");
    expect(css).toContain("::before { display: none; }");
    expect(css).toContain("@media print");
    expect(css).toContain("@media screen and (forced-colors: none)");
  });

  it("ignores touch/coarse pointers and reduced motion", () => {
    mockMedia(false, false);
    const coarseRender = renderRow({ currentMonth: "2026-11", lastCheckInMonth: "2026-10" });
    const coarseRow = screen.getByTestId("monthly-check-in-card");
    coarseRow.getBoundingClientRect = () => BOX;
    fireEvent(
      coarseRow,
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: 200,
        clientY: 250,
      }),
    );
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(coarseRow.dataset.pointerLit).toBeUndefined();
    coarseRender.unmount();

    mockMedia(true, true);
    renderRow({ currentMonth: "2026-11", lastCheckInMonth: "2026-10" });
    const reducedRow = screen.getByTestId("monthly-check-in-card");
    reducedRow.getBoundingClientRect = () => BOX;
    fireEvent(
      reducedRow,
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: 200,
        clientY: 250,
      }),
    );
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(reducedRow.dataset.pointerLit).toBeUndefined();
  });
});
