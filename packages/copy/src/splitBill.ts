/**
 * The words of the "Split a bill" calculator, read by web and the phone. The figures come from the
 * engine (`splitBillTool`).
 */
import type { SplitBillTool } from "@flump/finance-engine/calculators";
import { formatCurrency } from "@flump/format";

/** The tool's name and the line under it, in both apps' lists and on its page. */
export const SPLIT_BILL_ENTRY = {
  title: "Split a bill",
  description: "Work out what each person pays, with or without a tip.",
} as const;

export const SPLIT_BILL = {
  bill: "Bill total",
  tip: "Tip",
  tipHelp: "Leave this at 0% if service is already on the bill.",
  people: "People sharing",
  each: "Each person pays",
  controlsLabel: "The bill",
  contentLabel: "What each person pays",
} as const;

const money = (n: number) => formatCurrency(n, undefined, { fractionDigits: 2 });

/**
 * Under the figure: what is shared and between how many, so an empty field never hides the number
 * used, and who takes the odd pennies.
 */
export function splitBillCaption({ people, tip, total, payOneMore }: SplitBillTool): string {
  const tipWords = tip > 0 ? `a tip of ${money(tip)}` : "no tip";
  const whole = `${money(total)} between ${people} people, with ${tipWords}.`;
  if (payOneMore === 0) {
    return whole;
  }
  const who = payOneMore === 1 ? "1 person pays" : `${payOneMore} people pay`;
  return `${whole} ${who} ${money(0.01)} more, so it adds up.`;
}

/** The result in words, read out once the figures settle. */
export const splitBillAnnouncement = (tool: SplitBillTool): string =>
  `${SPLIT_BILL.each} ${money(tool.each)}. ${splitBillCaption(tool)}`;
