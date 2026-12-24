/** The sign that an import is waiting, on Home, in the menu and in Settings. */
export const WAITING_IMPORTS = {
  heading: "Imports to review",
  line: (n: number) =>
    n === 1
      ? "An import is waiting for your review. Nothing in it is saved yet."
      : `${n} imports are waiting for your review. Nothing in them is saved yet.`,
  action: (n: number) => (n === 1 ? "Review it" : "Review them"),
  menu: "Imports",
  badge: (n: number) => `${n} waiting`,
} as const;
