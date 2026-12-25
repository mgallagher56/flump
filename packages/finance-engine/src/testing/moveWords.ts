import type { MoveHomeWords } from "../plan-move-home.js";

export const MOVE_WORDS: MoveHomeWords = {
  rent: "Rent",
  deposit: "Deposit",
  mortgage: "Mortgage",
  propertyTax: (place) => `Tax ${place ?? "typed"}`,
  movingCosts: "Moving costs",
  sale: "Sale",
  councilTax: "Council tax",
  energy: "Energy",
};
