import { AI_APP_FORM, aiAppGuides } from "./aiAppSetup.js";

export type AiSetUpAppId = "claude" | "codex" | "chatgpt" | "gemini" | "other";

export interface AiSetUpApp {
  id: AiSetUpAppId;
  name: string;
  line: string;
  short: string;
  maker: { lead: string; rest: string };
  url?: string;
  unavailable?: true;
}

const OPENAI = {
  lead: "Your file goes to OpenAI, who make ChatGPT.",
  rest: "OpenAI's own terms and privacy policy cover it.",
};

export const AI_SET_UP_APPS: ReadonlyArray<AiSetUpApp> = [
  {
    id: "claude",
    name: "Claude",
    line: "Works on every plan. The free plan allows one custom connector.",
    short: "Claude",
    maker: {
      lead: "Your file goes to Anthropic, who make Claude.",
      rest: "Anthropic's own terms and privacy policy cover it.",
    },
    url: "https://claude.ai",
  },
  {
    id: "codex",
    name: "ChatGPT desktop app or Codex",
    line: "You set this up on a computer.",
    short: "ChatGPT",
    maker: OPENAI,
  },
  {
    id: "chatgpt",
    name: "ChatGPT on the web",
    line: "Business, Enterprise and Edu plans only",
    short: "ChatGPT",
    maker: OPENAI,
    url: "https://chatgpt.com",
  },
  {
    id: "gemini",
    name: "Gemini",
    line: "Not available in the UK yet",
    short: "Gemini",
    maker: {
      lead: "Your file goes to Google, who make Gemini.",
      rest: "Google's own terms and privacy policy cover it.",
    },
    unavailable: true,
  },
  {
    id: "other",
    name: "Another AI app",
    line: "It must let you add a custom connector.",
    short: "your AI app",
    maker: {
      lead: "Your file goes to the company that makes your AI app.",
      rest: "Its own terms and privacy policy cover it.",
    },
  },
];

/** A name at the start of a sentence: "your AI app" takes a capital. */
const startOf = (app: string) => `${app.charAt(0).toUpperCase()}${app.slice(1)}`;

export const aiSetUpApp = (id: string | null | undefined): AiSetUpApp | null =>
  AI_SET_UP_APPS.find((app) => app.id === id && !app.unavailable) ?? null;

export interface AiSetUpStep {
  title: string;
  hint?: string;
  copy?: string;
}

/** The steps for adding Flump to an app. Claude's are cut to four; the others are Connect AI's own. */
export function aiSetUpSteps(
  id: AiSetUpAppId,
  address: string,
  onPhone: boolean,
): Array<AiSetUpStep> {
  if (id === "claude") {
    return [
      onPhone
        ? {
            title: "Open claude.ai in your browser",
            hint: "This one part is on the website and not in the Claude app.",
          }
        : { title: "Open claude.ai in another tab", hint: "Or open the Claude desktop app." },
      {
        title: "Go to the Customize page and open Connectors",
        hint: "Press Add and then choose Add custom connector.",
      },
      { title: "Name it Flump and paste this address", copy: address },
      { title: "Sign in with your Flump account", hint: "Then come back here to approve it." },
    ];
  }
  const guide = aiAppGuides(address).find((app) => app.id === id);
  const named = AI_APP_FORM.rows.map(({ term, value }) => `${term}: ${value}`);
  return [
    ...(guide?.steps ?? []).map(({ text, copy }): AiSetUpStep => ({ title: text, copy })),
    ...(guide?.form ? [{ title: AI_APP_FORM.title, hint: named.join("\n"), copy: address }] : []),
    { title: "Come back here to approve it" },
  ];
}

/** The message to paste. The first part shows on its own, and the rest under "Read the whole message". */
export const AI_SET_UP_MESSAGE = {
  start:
    "Help me set up Flump from my own spreadsheet. Tell me what you found, and wait for me to agree before you send anything. If a date, an amount or a type is unclear, ask me.",
  rest: [
    "Use the Flump connector. First read what Flump already holds, so nothing is added twice.",
    "Send my accounts and their month-end balances with stage_import. Send my budget and anything else with stage_changes, using the same batchId so it all arrives as one import.",
    "Set more to true on every part except the last one.",
    "Leave out months that have not happened yet. Do not guess a figure.",
    "Do not say anything is saved. I check it all in Flump and save it there myself.",
  ],
} as const;

export const aiSetUpMessage = (): string =>
  [AI_SET_UP_MESSAGE.start, ...AI_SET_UP_MESSAGE.rest].join("\n\n");

/** The first screen: two ways to set up. */
export const SET_UP_START = {
  title: "How would you like to start?",
  description: "Both ways lead to the same Home page, and you can change any figure later.",
  questions: {
    chip: "Free",
    title: "Answer a few questions",
    line: "Type in ballpark figures as you go. It takes a few minutes.",
  },
  file: {
    chip: (price: string) => `Flump Plus at ${price}`,
    chipPhone: "Needs Flump Plus",
    title: "Bring my figures with an AI app",
    line: "Use a spreadsheet you keep or an export from another app.",
  },
  note: "Not sure yet? You can bring your figures in later, once you have had a look around.",
} as const;

export const AI_SET_UP = {
  saveAndExit: "Save and exit",
  close: "Close",
  carryOn: "Carry on with your file",
  backToFile: "Back to your file",
  back: "Back",
  next: "Next",
  stepOf: (step: number, of: number) => `Step ${step} of ${of}`,
  app: {
    title: "Which AI app do you use?",
    pickOne: "Pick your AI app to carry on.",
    description: "Not every AI app can connect to Flump yet, so check yours here before you pay.",
    legend: "Your AI app",
    none: "None of these?",
    noneLine: "Answer a few questions instead. It is free.",
  },
  before: {
    title: "Before you start",
    file: { label: "Your file", line: "You share it" },
    app: { line: "Reads your file" },
    flump: { label: "Flump", line: "You check it" },
    points: (app: string) => [
      `The file does not come to Flump. ${startOf(app)} sends us the figures it finds in it.`,
      "You check those figures first. Nothing is saved until you say so.",
    ],
    needsPlus: "This needs Flump Plus",
    renews:
      "You can bring in more figures at any time while you have Plus. It renews until you cancel.",
    buy: "Get Flump Plus",
    hasPlus: "This is included in your Flump Plus.",
    confirming:
      "Your payment has gone through and we are waiting for it to be confirmed. This can take a few minutes.",
    notComing:
      "If it has not come through by tomorrow, Manage subscription shows your payment and lets you cancel.",
    checkAgain: "Check again",
    ratherNot: "Would you rather not?",
  },
  data: {
    title: "What is in your file?",
    description: (app: string) =>
      `${startOf(app)} can read and suggest changes only in the parts of Flump you pick here.`,
    legend: "Parts of Flump",
    note: "Nothing is picked for you. You can change this later in Connect AI.",
    pickOne: "Pick at least one to carry on.",
    failed: "We could not save your choice. Try again.",
  },
  connect: {
    title: (app: string) => `Add Flump to ${app}`,
    description: (app: string) => `You do this part in ${app} itself.`,
    nextUp: (app: string) => `Next, you send ${app} your file`,
    computerTitle: "Is your file on a computer?",
    computerLine: "Sign in at app.flump.io there and pick your AI app again to carry on.",
    waiting: (app: string) => `Waiting for ${app} to sign in`,
    open: (app: string) => `Open ${app}`,
    openClaude: "Open claude.ai",
    copy: "Copy",
    copyAddress: "Copy the address",
    copied: "Address copied",
    textCopied: "Copied",
    copyFailed: "We could not copy it. Select the text and copy it yourself.",
    checkFailed: "We could not check for your AI app. Try again.",
  },
  approve: {
    unnamed: "an unnamed AI app",
    asked: (app: string) => `${startOf(app)} is waiting for you to approve it.`,
    look: "Review and approve",
    title: (app: string) => `Approve ${app}?`,
    line: (app: string) =>
      `${startOf(app)} has signed in to your Flump account. It can do nothing until you approve it.`,
    read: "Read what you picked:",
    propose: "Suggest changes:",
    proposeLine: "This is how your figures come in. Each one waits for you to check it.",
    note: (app: string) =>
      `${startOf(app)} cannot save anything itself, and Flump has no way to make payments. You can disconnect it at any time.`,
    signedIn: (date: string) => `Signed in on ${date}.`,
    several: "More than one sign-in is waiting. This is one of them.",
    disconnectsAll: (app: string) =>
      `Not me disconnects every ${app} sign-in, including any you approved before.`,
    notMe: "Not me",
    approve: "Approve",
    failed: "We could not approve it. Try again.",
    refuseFailed: "We could not disconnect it. Try again.",
  },
  send: {
    title: (app: string) => `Send ${app} your file`,
    description: (app: string) =>
      `Start a new chat in ${app}, attach your file and then paste this message.`,
    fileName: "Household money.xlsx",
    fileLabel: "Your file",
    readAll: "Read the whole message",
    readLess: "Show less",
    ticks: [
      "A spreadsheet works, and so does an export from a bank or another money app.",
      "Take out anything you would rather not share, such as account numbers.",
    ],
    copyAndOpen: (app: string) => `Copy and open ${app}`,
    copy: "Copy the message",
    copied: "Message copied",
    waiting: "Waiting for your figures",
  },
  arriving: {
    title: "Your figures are arriving",
    soFar: (app: string) => `From ${app} so far`,
    accounts: "Accounts",
    balances: "Monthly balances",
    budgetLines: "Budget lines",
    other: "Other records",
    toCome: "Still to come",
    line: (app: string) =>
      `${startOf(app)} is still sending. You can close Flump, and Home will show when everything is ready to check.`,
    waiting: "Waiting for the next part",
    check: "Check figures",
    ready: "All your figures are in and ready to check.",
  },
  check: {
    title: "Check your figures",
    description: "Untick anything you do not want. Nothing is saved yet.",
  },
  finish: {
    saved: "Your figures are saved",
    title: "What your file left out",
    description: "Flump uses these to work out your tax and take-home pay. Skip any you like.",
    descriptionOutsideUk: "Flump uses these to work out your money each month. Skip any you like.",
    nothingLeft: "There is nothing else to fill in.",
    skip: "Skip",
    finish: "Finish and open Home",
    failed: "We could not save your answers. Nothing you typed is lost. Try again.",
  },
  loadFailed: "We could not see how far you have got. Try again.",
  tryAgain: "Try again",
} as const;

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

/** "5 accounts, 120 monthly balances and 14 budget lines", leaving out what there is none of. */
export function savedFiguresLine(counts: {
  accounts: number;
  balances: number;
  other: number;
}): string {
  const parts = [
    ...(counts.accounts > 0 ? [plural(counts.accounts, "account", "accounts")] : []),
    ...(counts.balances > 0
      ? [plural(counts.balances, "monthly balance", "monthly balances")]
      : []),
    ...(counts.other > 0 ? [plural(counts.other, "other record", "other records")] : []),
  ];
  const last = parts.pop();
  return last === undefined ? "" : parts.length > 0 ? `${parts.join(", ")} and ${last}` : last;
}

/** Home's offer to bring figures in from a file with an AI app. */
export const AI_SET_UP_OFFER = {
  chip: "Flump Plus",
  title: "Keep your figures in a spreadsheet?",
  line: "Bring in past months and your whole budget with an AI app.",
  notNow: "Not now",
  action: "See how it works",
  failed: "We could not put this away. Try again.",
} as const;
