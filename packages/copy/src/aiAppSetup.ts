/**
 * How to add Flump to each AI app: the one source for web's and the phone's Connect AI pages.
 *
 * Each app's steps come from its own help pages, read on `AI_APPS_CHECKED_ON`. Only Claude has been
 * connected to Flump by hand. When an app changes its screens, read its page again, correct the
 * steps and move the date.
 */
import { formatDate } from "@flump/format";

export const AI_APPS_CHECKED_ON = "2026-12-24";

/** The name to type for Flump in an AI app. */
const CONNECTOR_NAME = "Flump";
/** The name in a typed command, which takes no spaces or capitals. */
const COMMAND_NAME = "flump";

export type AiAppId =
  | "claude"
  | "claudeCode"
  | "chatgpt"
  | "codex"
  | "gemini"
  | "antigravity"
  | "cursor"
  | "other";

interface AiAppStep {
  text: string;
  /** Text to copy for this step: a command, or the lines for a settings file. */
  copy?: string;
}

export interface AiAppGuide {
  id: AiAppId;
  name: string;
  /** Who can use it, when that is not everyone. */
  availability?: string;
  steps: ReadonlyArray<AiAppStep>;
  /** Whether the app asks for the connection in a form, so "What to put in each box" helps. */
  form: boolean;
  /** The app maker's own help page. */
  help?: { label: string; href: string };
}

/** Every app's steps, with Flump's address already in the commands. */
export function aiAppGuides(address: string): ReadonlyArray<AiAppGuide> {
  return [
    {
      id: "claude",
      name: "Claude",
      availability:
        "Works on every plan. The free plan allows one added connector. On a Team or Enterprise plan, an owner adds it first.",
      steps: [
        { text: "On claude.ai or in the Claude desktop app, open Customize, then Connectors." },
        { text: "Choose Add, then Add custom connector. Fill in the boxes as below." },
        { text: "Sign in with your Flump account when Claude asks." },
        { text: "Once it is added here, you can use it in Claude on your phone too." },
      ],
      form: true,
      help: {
        label: "Claude's help page",
        href: "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp",
      },
    },
    {
      id: "claudeCode",
      name: "Claude Code",
      steps: [
        {
          text: "Run this in your terminal.",
          copy: `claude mcp add --scope user --transport http ${COMMAND_NAME} ${address}`,
        },
        { text: "In Claude Code, type /mcp, choose flump, then Authenticate." },
        { text: "Sign in with your Flump account." },
      ],
      form: false,
      help: {
        label: "Claude Code's help page",
        href: "https://code.claude.com/docs/en/mcp-quickstart",
      },
    },
    {
      id: "chatgpt",
      name: "ChatGPT on the web",
      availability:
        "OpenAI lists this for Business, Enterprise and Edu plans only. On Business, an admin or owner adds it.",
      steps: [
        {
          text: "Open Plugins on chatgpt.com and press the plus button. Then choose Add custom MCP server.",
        },
        { text: "Fill in the boxes as below." },
        { text: "Tick the box to say you understand, then choose Create as a plugin." },
        { text: "Install it and sign in with your Flump account." },
        { text: "Start a new chat and type @ to choose Flump." },
      ],
      form: true,
      help: {
        label: "ChatGPT's help page",
        href: "https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt",
      },
    },
    {
      id: "codex",
      name: "Codex and the ChatGPT desktop app",
      steps: [
        { text: "Open Settings in the app and go to MCP servers. Then choose Add server." },
        {
          text: "Fill in the boxes as below. If it asks for a type, choose Streamable HTTP. Save it and then choose Restart.",
        },
        { text: "Choose Authenticate and sign in with your Flump account." },
        {
          text: "Using Codex in a terminal? Run these two lines instead.",
          copy: `codex mcp add ${COMMAND_NAME} --url ${address}\ncodex mcp login ${COMMAND_NAME}`,
        },
      ],
      form: true,
      help: { label: "Codex's help page", href: "https://learn.chatgpt.com/docs/extend/mcp" },
    },
    {
      id: "gemini",
      name: "Gemini",
      availability:
        "Not available in the UK yet. Google offers it in the US only, in English, to people aged 18 or over with a personal account and History turned on.",
      steps: [
        { text: "In Gemini's settings, open Connected Apps and choose to add a custom app." },
        { text: "Fill in the boxes as below." },
        { text: "Sign in with your Flump account when Gemini asks." },
      ],
      form: true,
      help: {
        label: "Gemini's help page",
        href: "https://support.google.com/gemini/answer/17209137",
      },
    },
    {
      id: "antigravity",
      name: "Google Antigravity",
      steps: [
        { text: "Open Plugins, press Installed, then find MCP Servers in the list." },
        { text: "Press Add MCP Server and pick the custom kind." },
        { text: "Fill in the boxes as below. Leave the OAuth client on Automatic." },
        {
          text: "Choose Add, then choose Authenticate and sign in with your Flump account. If you are given a code, paste it back into Antigravity.",
        },
      ],
      form: true,
      help: { label: "Antigravity's help page", href: "https://antigravity.google/docs/mcp" },
    },
    {
      id: "cursor",
      name: "Grok Build (was Cursor)",
      steps: [
        {
          text: "Add this to the file .cursor/mcp.json in your home folder. If the file already lists other servers, add only the flump line to them.",
          copy: JSON.stringify({ mcpServers: { [COMMAND_NAME]: { url: address } } }, null, 2),
        },
        { text: "Restart the app." },
        { text: "Open Customize, turn Flump on and sign in with your Flump account." },
      ],
      form: false,
      help: {
        label: "Grok Build's help page",
        href: "https://docs.grok.com/build/agents-window/mcp",
      },
    },
    {
      id: "other",
      name: "Another AI app",
      availability:
        "Your app needs to let you add a custom connector, sometimes called a remote MCP server, and sign in with OAuth.",
      steps: [
        { text: "In your app's settings, look for connectors, plugins or MCP servers." },
        { text: "Add a custom one and fill in the boxes as below." },
        { text: "Sign in with your Flump account when it asks." },
      ],
      form: true,
    },
  ];
}

/** What to put in each box of an AI app's form. The address is shown with a Copy button. */
export const AI_APP_FORM = {
  title: "What to put in each box",
  addressLabel: "Address, or server URL",
  rows: [
    { term: "Name", value: CONNECTOR_NAME },
    { term: "Sign-in method", value: "OAuth. If it is already chosen, leave it." },
    { term: "OAuth client", value: "Leave it as it is." },
    { term: "Client ID, client secret and extra headers", value: "Leave these empty." },
  ],
} as const;

export const AI_APP_SETUP = {
  title: "Add Flump to your AI app",
  description: "You do this part in the AI app itself. Choose yours to see its steps.",
  appLabel: "Your AI app",
  /** The three parts of the page, in order, beside each section's heading. */
  stepLabel: (n: 1 | 2 | 3) => `Step ${n}`,
  /** After the app's own steps: the last part happens back in Flump. */
  next: "Flump asks you to approve the app, either as you sign in or here in step 3. It reads nothing until you do.",
  copy: "Copy",
  copyAddress: "Copy the address",
  copyStep: "Copy this text",
  addressCopied: "Address copied",
  stepCopied: "Copied",
  checked: `Steps last checked on ${formatDate(AI_APPS_CHECKED_ON)}. AI apps change often, so yours may look a little different.`,
  problemsTitle: "If something goes wrong",
  problems: [
    "The AI app stops working or asks you to sign in. Sign in to Flump again from its connector settings, then approve it. Each new sign-in needs your approval.",
    "You want to use a different Flump account. Disconnect the app here and sign out of Flump in your browser. Then sign in again from the AI app with the other account.",
    "The app does not show in step 3. Check that you are signed in to the same Flump account here, then ask your AI app something about Flump.",
  ],
  factsTitle: "What a connected app can do",
  guideLink: "Connect AI on the Flump website",
} as const;
