import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { DepthPicture } from "./DepthPicture";
import type { DepthPictureKind } from "./DepthPicture";

const rows = () => {
  const values = screen.getAllByRole("definition").map((value) => value.textContent);
  return screen.getAllByRole("term").map((term, i) => [term.textContent, values[i]]);
};

describe("DepthPicture", () => {
  it.each<[DepthPictureKind, string, string, Array<[string, string]>]>([
    [
      "tax-years",
      "Income by tax year",
      "Income by tax year: 2024/25 £22,000 (costs £2,400, tax bill £1,828, remaining £17,772), 2025/26 £26,000 (costs £3,100, tax bill £2,686, remaining £20,214), 2026/27 £30,000 (costs £4,000, tax bill £3,492, remaining £22,508)",
      [
        ["Costs in 2026/27", "£4,000"],
        ["Tax bill for 2026/27", "£3,492"],
        ["Remaining", "£22,508"],
      ],
    ],
    [
      "retirement",
      "Yearly income from 67",
      "Yearly income: State Pension £12,548, Workplace pension £10,307. Target £26,000",
      [
        ["State Pension", "£12,548"],
        ["Workplace pension", "£10,307"],
      ],
    ],
    [
      "overpayment",
      "£100 more a month",
      "What is owed: £155,000 now, paid off in November 2053 at £800 a month or November 2048 at £900 a month",
      [
        ["£800 a month", "Ends November 2053"],
        ["£900 a month", "Ends November 2048"],
      ],
    ],
    [
      "joint-share",
      "Joint savings",
      "Joint savings: Your share £4,000, Other person £4,000",
      [
        ["Your share", "£4,000"],
        ["Other person", "Not counted"],
      ],
    ],
  ])("draws %s as a named example, with every amount in words", (kind, title, label, list) => {
    render(<DepthPicture kind={kind} />);
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe(title);
    expect(screen.getByText("Example")).toBeDefined();
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(label);
    expect(rows()).toEqual(list);
  });

  it.each<[DepthPictureKind, string]>([
    ["retirement", "£22,855 a year Target: £26,000"],
    ["joint-share", "£4,000 counts Balance: £8,000"],
  ])("writes the figure %s comes to over its bar", (kind, line) => {
    render(<DepthPicture kind={kind} />);
    expect(screen.getByRole("strong").parentElement?.textContent).toBe(line);
  });

  it.each<[DepthPictureKind, string]>([
    ["retirement", "Assumes 5% growth and 2% inflation a year, and a full State Pension."],
    ["overpayment", "These are estimates. They assume the rates and payments stay the same."],
  ])("says what the estimate of %s rests on", (kind, line) => {
    render(<DepthPicture kind={kind} />);
    expect(screen.getByText(line)).toBeDefined();
  });

  it("names the mortgage's rate", () => {
    render(<DepthPicture kind="overpayment" />);
    expect(screen.getByText("What is owed on a £155,000 mortgage at 4.19%")).toBeDefined();
  });

  it("carries the fixed estimate label only where tax is worked out", () => {
    const labelled = (["tax-years", "retirement", "overpayment", "joint-share"] as const).filter(
      (kind) => {
        const { unmount } = render(<DepthPicture kind={kind} />);
        const found = screen.queryByTestId("unverified-label") !== null;
        unmount();
        return found;
      },
    );
    expect(labelled).toEqual(["tax-years", "retirement"]);
  });
});
