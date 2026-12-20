import type { AskShownBlock } from "@flump/api-contract";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { AskAnswer } from "./AskAnswer";

const BLOCKS: Array<AskShownBlock> = [
  { kind: "heading", pieces: [{ text: "Your budget" }] },
  {
    kind: "paragraph",
    pieces: [
      { text: "You bring in " },
      { slot: "income", kind: "money", value: 2500, sent: 2500 },
      { text: " and " },
      { slot: "line_1", kind: "label", value: "Gym", sent: "Lifestyle 1" },
      { text: " costs " },
      { slot: "line_1_monthly", kind: "money", value: 45.5, sent: 50 },
      { text: "." },
    ],
  },
  {
    kind: "list",
    items: [
      [
        { text: "Loan to value " },
        { slot: "loan_to_value", kind: "percent", value: 62.5, sent: 63 },
      ],
      [{ text: "Fix ends in " }, { slot: "months_to_fix_end", kind: "months", value: 1, sent: 1 }],
      [{ text: "Again " }, { slot: "income", kind: "money", value: 2500, sent: 2500 }],
    ],
  },
];

describe("<AskAnswer />", () => {
  it("renders the blocks with Flump's figures in en-GB through the shared figure components", () => {
    render(<AskAnswer blocks={BLOCKS} onAskAnother={vi.fn()} />);
    const answer = screen.getByTestId("ask-answer");
    expect(within(answer).getByRole("heading", { name: "Your budget" }).tagName).toBe("H4");
    expect(answer.textContent).toContain("You bring in £2,500 and Gym costs £45.50.");
    const items = within(answer)
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    // A percent keeps its one place, a single month reads "1 month".
    expect(items).toEqual(["Loan to value 62.5%", "Fix ends in 1 month", "Again £2,500"]);
    // Each amount is a tabular figure span from Money, not loose text.
    const amount = within(answer).getAllByText("£2,500")[0];
    expect(amount?.className).toContain("tabular-nums");
  });

  it("closes with the ideas footer, and no tax caveat", () => {
    render(<AskAnswer blocks={BLOCKS} onAskAnother={vi.fn()} />);
    expect(
      screen.getByText(
        "Written by AI from your figures. These are general ideas, not advice. What you change is up to you.",
      ).tagName,
    ).toBe("P");
    expect(screen.queryByTestId("ask-tax-notice")).toBeNull();
    expect(screen.getByTestId("ask-answer").textContent).not.toContain("Unverified estimate.");
  });

  it("lists each figure once as it was sent (rounded), by Flump's own names, never the person's labels", () => {
    render(<AskAnswer blocks={BLOCKS} onAskAnother={vi.fn()} />);
    const sent = screen.getByTestId("ask-sent");
    expect(within(sent).getByText("What was sent, amounts rounded").tagName).toBe("SUMMARY");
    const rows = [...sent.querySelectorAll("dl > div")].map((row) => [
      row.querySelector("dt")?.textContent,
      row.querySelector("dd")?.textContent,
    ]);
    expect(rows).toEqual([
      ["Income", "£2,500"],
      // £45.50 shown, £50 sent; 62.5% shown, 63% sent.
      ["Budget line 1", "£50"],
      ["Loan to value", "63%"],
      ["Months to fix end", "1 month"],
    ]);
    expect(sent.textContent).not.toContain("Gym");
    expect(sent.textContent).not.toContain("£45.50");
    // The sent amounts are tabular figures too.
    expect(within(sent).getByText("£50").className).toContain("tabular-nums");
  });

  it("leaves out of what was sent a figure whose sent value is unknown (an older backend)", () => {
    render(
      <AskAnswer
        blocks={[
          {
            kind: "paragraph",
            pieces: [
              { slot: "income", kind: "money", value: 2512.34, sent: null },
              { slot: "essentials", kind: "money", value: 1234.56, sent: 1230 },
            ],
          },
        ]}
        onAskAnother={vi.fn()}
      />,
    );
    const sent = screen.getByTestId("ask-sent");
    expect([...sent.querySelectorAll("dt")].map((dt) => dt.textContent)).toEqual(["Essentials"]);
    expect(sent.textContent).not.toContain("£2,512.34");
  });

  it("keeps a percent's one place when floating point cannot hold it exactly", () => {
    render(
      <AskAnswer
        blocks={[
          {
            kind: "paragraph",
            pieces: [{ slot: "loan_to_value", kind: "percent", value: 1.1, sent: 1 }],
          },
        ]}
        onAskAnother={vi.fn()}
      />,
    );
    // 1.1 * 10 is 11.000000000000002 in floating point: still "1.1%", not "1.10%".
    expect(screen.getByTestId("ask-answer").querySelector("p")?.textContent).toBe("1.1%");
  });

  it("shows a label slot as a tabular figure", () => {
    render(<AskAnswer blocks={BLOCKS} onAskAnother={vi.fn()} />);
    expect(screen.getByText("Gym").className).toContain("tabular-nums");
  });

  it("has one quiet notice outside what was sent", () => {
    render(<AskAnswer blocks={BLOCKS} onAskAnother={vi.fn()} />);
    const answer = screen.getByTestId("ask-answer");
    const sent = screen.getByTestId("ask-sent");
    const notices = [...answer.querySelectorAll(":scope > p")].filter((p) => !sent.contains(p));
    expect(notices).toHaveLength(1);
    expect(sent.querySelectorAll("p")).toHaveLength(0);
  });

  it("Ask another goes back", () => {
    const back = vi.fn();
    render(<AskAnswer blocks={BLOCKS} onAskAnother={back} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask another" }));
    expect(back).toHaveBeenCalledTimes(1);
  });
});
