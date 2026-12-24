import type { Feature } from "./featureAreas";
import { AI_CONNECTION_LINK } from "./featureLinks";

/**
 * The one line about changes proposed through the AI connection (#661's meaning in plainer words,
 * E16 PR 12 round 3; imports and change sets, 11 December 2026). The security page renders it.
 */
export const AI_STAGING_SENTENCE =
  "An AI app you approve can propose changes. Nothing is saved until you check the changes and save them in Flump.";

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
    text: "Use your own words to ask about the figures you have saved.",
    example: "When does the fixed rate on my mortgage end?",
  },
  {
    id: "spreadsheet",
    title: "Set up from your spreadsheet",
    text: "Bring in the figures from the spreadsheet you already use. There is no need to type them in. Your AI assistant reads it and proposes everything, then you check and save it in Flump.",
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

export type AiSetupWayId = "connector" | "summary";

interface AiSetupWay {
  id: AiSetupWayId;
  title: string;
  steps: ReadonlyArray<string>;
}

/** Said once above the ways: each of them needs it (the web app's `needsData`). */
export const AI_SETUP_FIRST =
  "First, open Connect AI in Settings in Flump and turn on what AI can use.";

/** "How to get it": the ways to use an AI app with Flump, each in short steps. */
export const AI_SETUP_WAYS: ReadonlyArray<AiSetupWay> = [
  {
    id: "connector",
    title: "Connect your AI app",
    steps: [
      "Choose your AI app in Flump and follow its steps to add Flump to it.",
      "Sign in with your Flump account when the app asks.",
      "Approve it in Flump. It reads nothing until you do.",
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
    text: "Your AI app connects when you sign in with your Flump account (OAuth). Flump has steps for Claude, ChatGPT, Codex, Gemini and other apps that support this. Some apps limit it to certain plans or countries.",
  },
  {
    term: "Your figures",
    text: "Your AI app reads your figures through Flump's tools, which use the same calculation code as the Flump app.",
  },
  { term: "Limits", text: "Each connection can make 60 tool calls a minute and 300 an hour." },
  { term: "Payments", text: "Flump's AI tools have no payment feature." },
];

/** The AI connection, presented like any other feature (owner, 20 November 2026). */
export const AI_CONNECTION: Feature = {
  ...AI_CONNECTION_LINK,
  h1: "Connect AI",
  lead: "Use Claude, ChatGPT or another AI assistant with the figures you keep in Flump.",
  // The three plain uses (owner, 21 December 2026), in the words of the page's cards.
  facts: [AI_USES[0].text, AI_USES[1].text, AI_USES[2].text],
  depth: [],
  sample: "none",
  meta: {
    title: "Connect AI | Flump",
    description:
      "Use your own AI assistant with your Flump figures. Ask questions, set Flump up from your spreadsheet and keep your work records up to date.",
  },
};

/** The note in the page's hero while Flump Plus and Connect AI are both open to everyone. */
export const AI_CONNECTION_PLUS_ACCESS = "Part of Flump Plus.";
