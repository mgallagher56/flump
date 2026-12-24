import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { formatCurrency } from "@flump/format";
import { useMemo } from "react";
import { useAmountsHidden } from "../../../theme/hideAmounts";

const escaped = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

function withoutFigures(text: string, mask: string): string {
  const [before = "", after = ""] = formatCurrency(0).split("0");
  const amount = `-?${escaped(before)}\\d(?:[\\d,.]*\\d)?${escaped(after)}`;
  const percentage = String.raw`\d+(?:\.\d+)?%`;
  return text.replaceAll(new RegExp(`${amount}|${percentage}`, "g"), mask);
}

export interface FigureWords {
  hidden: boolean;
  shown: (text: string) => string;
  spoken: (text: string) => string;
}

export function useFigureWords(): FigureWords {
  const hidden = useAmountsHidden();
  return useMemo(
    () => ({
      hidden,
      shown: (text) => (hidden ? withoutFigures(text, HIDE_AMOUNTS.mask) : text),
      spoken: (text) => (hidden ? withoutFigures(text, HIDE_AMOUNTS.spoken) : text),
    }),
    [hidden],
  );
}
