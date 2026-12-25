import type { PlusPictureProps } from "./PlusPicture";

export const plusPictureStates = {
  plans: { picture: "plans" },
  nextYears: { picture: "nextYears" },
  chat: { picture: "chat" },
  invoices: { picture: "invoices" },
  receipts: { picture: "receipts" },
  workToCheck: { picture: "workToCheck" },
} satisfies Record<string, PlusPictureProps>;
