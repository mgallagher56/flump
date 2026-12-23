/**
 * The one line about changes proposed through the AI connection (#661's meaning in plainer words,
 * E16 PR 12 round 3; imports and change sets, 11 December 2026). The security page renders it.
 */
export const AI_STAGING_SENTENCE =
  "Letting Connect AI propose changes is off by default. Nothing is saved until you check the changes and save them in Flump.";

/** One thing a person can do with Connect AI: a short title, one or two sentences and an example request. */
interface AiUse {
  id: string;
  title: string;
  text: string;
  example: string;
}

/**
 * The three plain uses the Connect AI page leads with (owner, 21 December 2026: stop talking to
 * developers). Never mention reading emails, Slack or other messages as a source (copy guide 5.16).
 */
export const AI_USES: readonly [AiUse, AiUse, AiUse] = [
  {
    id: "ask",
    title: "Ask about your figures",
    text: "Ask questions about the figures you have saved, in your own words.",
    example: "When does the fixed rate on my mortgage end?",
  },
  {
    id: "spreadsheet",
    title: "Set up from your spreadsheet",
    text: "Keep the figures from the spreadsheet you already use, without typing them in. Your AI assistant reads it and proposes everything, then you check and save it in Flump.",
    example:
      "Here is the spreadsheet I keep for my money. Set up my accounts, balances and budget in Flump from it.",
  },
  {
    id: "records",
    title: "Keep your records up to date",
    text: "Describe your work, hours and clients in your own words. Your AI assistant turns them into work log entries and draft invoices for you to check.",
    example:
      "I worked six hours for Hartley Studio on Monday and four on Tuesday. Add it to my work log and draft an invoice.",
  },
];

/** What a person controls, in the words of the app's Connect AI settings (owner, 20 and 21 December 2026). */
export const AI_TRUST_POINTS = [
  { id: "choose", text: "You choose what AI can use. Each area stays off until you share it." },
  { id: "hidden", text: "Names and details stay hidden unless you turn them on." },
  {
    id: "never-sent",
    text: "Connected AI apps never get your notes, receipts or client contact details.",
  },
  { id: "check", text: "Nothing is saved until you check it and save it in Flump." },
  { id: "worked-out", text: "Tax and debt figures are worked out by Flump, not by the AI model." },
  { id: "disconnect", text: "You can disconnect an AI app at any time." },
] as const;

export type AiSetupWayId = "connector" | "token" | "summary";

interface AiSetupWay {
  id: AiSetupWayId;
  title: string;
  steps: ReadonlyArray<string>;
}

/** Said once above the three ways: each of them needs it (the web app's `needsData`). */
export const AI_SETUP_FIRST =
  "First, turn on what AI can use, in Settings in Flump. The address for your AI app is there too.";

/** "How to get it": the three ways to use an AI app with Flump, each in short steps. */
export const AI_SETUP_WAYS: ReadonlyArray<AiSetupWay> = [
  {
    id: "connector",
    title: "Claude and ChatGPT",
    steps: [
      "Add Flump as a connector, at the address in Flump.",
      "Sign in with your Flump account.",
      "Approve it in Flump.",
    ],
  },
  {
    id: "token",
    title: "Other AI apps",
    steps: [
      "Create a token in Flump.",
      "Add Flump to your AI app, at the address in Flump.",
      "Paste the token when asked.",
    ],
  },
  {
    id: "summary",
    title: "No AI app that can connect?",
    steps: ["Copy a summary of your figures in Flump.", "Paste it into any AI assistant."],
  },
];

/** The "Technical details" drawer: no tool names or scopes (copy guide 5.16). */
export const AI_TECH_FACTS: ReadonlyArray<{ term: string; text: string }> = [
  {
    term: "Open standard",
    text: "Connect AI uses the Model Context Protocol (MCP), an open standard that AI apps use to connect to other services.",
  },
  {
    term: "Signing in",
    text: "Claude and ChatGPT connect when you sign in with your Flump account. Other apps that support MCP connect with a token you create in Flump.",
  },
  {
    term: "Your figures",
    text: "Your AI app reads your figures through Flump's tools, which use the same calculation code as the Flump app.",
  },
  { term: "Limits", text: "Each connection can make 60 tool calls a minute and 300 an hour." },
  { term: "Payments", text: "Flump's AI tools have no payment feature." },
];
