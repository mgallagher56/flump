import type { FeatureKey } from "@flump/api-contract";

/** The help centre's topics, in the order they are listed. */
export const HELP_TOPICS = [
  { key: "start", title: "Get started", line: "Set up Flump and add your figures" },
  {
    key: "accounts",
    title: "Accounts and check-in",
    line: "Balances, net worth and closed accounts",
  },
  { key: "budget", title: "Budget", line: "Bills, categories and breathing room" },
  {
    key: "income",
    title: "Income and Self Assessment",
    line: "Take-home pay, tax records and receipts",
  },
  { key: "work", title: "Work log and invoices", line: "Hours, invoices and payments" },
  {
    key: "savings",
    title: "Savings and retirement",
    line: "Goals, pension pots and your retirement plan",
  },
  { key: "debt", title: "Debt and borrowing", line: "Cards, loans and your mortgage" },
  { key: "ai", title: "Connect AI", line: "Use an AI app with your figures" },
  {
    key: "you",
    title: "Your account and privacy",
    line: "Sign-in, app lock, export and deleting",
  },
] as const;

export type HelpTopicKey = (typeof HELP_TOPICS)[number]["key"];

/** How to do it in one app: the page to open, then the steps, with `**words**` as they are on screen. */
export interface HelpWay {
  readonly open: { readonly label: string; readonly path: string };
  readonly steps: ReadonlyArray<string>;
  /** What the picture under a step shows, by the step's number. */
  readonly pictures?: Readonly<Record<number, string>>;
}

/** The step's picture on the site, without its theme and file type: "add-a-bill-web-2". */
export const helpPictureName = (
  article: Pick<HelpArticle, "id">,
  app: "phone" | "web",
  step: number,
): string => `${article.id}-${app}-${step}`;

export interface HelpQuestion {
  readonly question: string;
  readonly answer: string;
  /** The rollout switch of what it is about. The question is hidden until that is on. */
  readonly feature?: FeatureKey;
}

export interface HelpArticle {
  /** The address on the site, which never changes once it is published. */
  readonly id: string;
  readonly topic: HelpTopicKey;
  readonly title: string;
  /** The short answer the apps show. */
  readonly answer: string;
  /** Everyday words people type that the article does not use. Search reads them and nothing shows them. */
  readonly words: string;
  readonly phone?: HelpWay;
  readonly web?: HelpWay;
  readonly questions?: ReadonlyArray<HelpQuestion>;
  readonly related: ReadonlyArray<string>;
  /** The parts of the features map this explains, as `app/page.section`. */
  readonly parts: ReadonlyArray<string>;
  /** The rollout switch of its area. The article is hidden until that is on. */
  readonly feature?: FeatureKey;
  /** A second switch the article waits for, such as Flump Plus for what only Plus has. */
  readonly alsoNeeds?: FeatureKey;
}

export interface HelpTextPart {
  readonly text: string;
  readonly strong: boolean;
}

/** "Select **Save**." as its plain and bold parts, in order. */
export function helpTextParts(text: string): Array<HelpTextPart> {
  return text
    .split("**")
    .map((part, index) => ({ text: part, strong: index % 2 === 1 }))
    .filter((part) => part.text !== "");
}

/** The same words with no marks, for search and screen readers. */
export const plainHelpText = (text: string): string => text.replaceAll("**", "");
