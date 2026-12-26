import type { HelpArticle } from "./article.js";

export const AI_ARTICLES = [
  {
    id: "connect-an-ai-app",
    topic: "ai",
    title: "Connect an AI app",
    answer:
      "Connect Claude, ChatGPT or another AI app to ask about your saved figures. It reads nothing until you approve it in Flump.",
    words: "chatgpt claude gemini assistant mcp connector link integration chatbot codex cursor",
    phone: {
      open: { label: "Open Connect AI", path: "/page/connectAi" },
      steps: [
        "Open **More**, then **Settings**, then **Connect AI**.",
        "Under **What AI can use**, turn on **Let AI use my Flump data**. Select **Choose what AI can use** to share less.",
        "Under **Add Flump to your AI app**, choose your app and follow its steps.",
        "Sign in with your Flump account when the AI app asks.",
        "Flump asks you to approve the app, either as you sign in or on the Connect AI page. It reads nothing until you do.",
      ],
    },
    web: {
      open: { label: "Open Connect AI", path: "/app/settings?tab=connect-ai" },
      steps: [
        "Select your picture or initials at the top, then **Settings**. Open **Connect AI**.",
        "Under **What AI can use**, turn on **Let AI use my Flump data**. Select **Choose what AI can use** to share less.",
        "Under **Add Flump to your AI app**, choose your app and follow its steps.",
        "Sign in with your Flump account when the AI app asks.",
        "Flump asks you to approve the app, either as you sign in or on the Connect AI page. It reads nothing until you do.",
      ],
    },
    questions: [
      {
        question: "Can the AI app see names?",
        answer:
          "Names and details stay hidden unless you turn on **Show names and details**, under **Choose what AI can use**.",
      },
      {
        question: "Can it change my figures?",
        answer:
          "It can propose changes. Nothing is saved until you review the changes and save them in Flump.",
      },
      {
        question: "Do I need Flump Plus?",
        answer: "Yes. Connect AI is part of Flump Plus.",
        feature: "plus",
      },
      {
        question: "How do I disconnect an app?",
        answer:
          "Select **Disconnect** beside it under **Connected apps**. It can read nothing more, but Flump cannot take back what it has already read.",
      },
      {
        question: "Why is an app I did not add waiting for approval?",
        answer:
          "Someone may have sent you a sign-in link from their own AI app. Select **Disconnect** beside it, and approve only an app you connected yourself.",
      },
    ],
    related: ["review-ai-changes", "download-your-data"],
    parts: [
      "web/settings.ai-data-access",
      "web/settings.ai-app-setup",
      "web/settings.ai-connected-apps",
      "mobile/mobile-more-page.connect-ai-data-access",
      "mobile/mobile-more-page.connect-ai-setup-steps",
      "mobile/mobile-more-page.connect-ai-connected-apps",
    ],
    feature: "connectAi",
  },
  {
    id: "review-ai-changes",
    topic: "ai",
    title: "Check what an AI app wants to change",
    answer:
      "Changes from an AI app wait in Imports. Nothing is saved until you check them and save.",
    words: "import approve proposed suggested spreadsheet upload undo reject discard assistant",
    phone: {
      open: { label: "Open Imports", path: "/page/imports" },
      steps: [
        "Open **More**, then **Imports**.",
        "Select the import that is ready to review.",
        "If it asks which figures to keep, choose and select **Next**.",
        "Check each change. Tick the ones you want to save and untick the rest.",
        "Select the save button, which says how much it will save.",
      ],
    },
    web: {
      open: { label: "Open Imports", path: "/app/imports" },
      steps: [
        "Select your picture or initials at the top, then **Settings**. Open **Connect AI**.",
        "Select **Review imports**, then the import that is ready to review.",
        "If it asks which figures to keep, choose and select **Next**.",
        "Check each change. Tick the ones you want to save and untick the rest.",
        "Select the save button, which says how much it will save.",
      ],
    },
    questions: [
      {
        question: "Can I undo it after I save?",
        answer:
          "You can undo changes for 30 days after you save them. Open the import again and select the undo button.",
      },
      {
        question: "What if I do not want any of it?",
        answer: "Select **Discard**. Nothing from the import is saved.",
      },
      {
        question: "What happens if I leave it?",
        answer: "Changes you do not save are cleared after 7 days.",
      },
    ],
    related: ["connect-an-ai-app"],
    parts: [
      "web/settings.security-imports",
      "web/imports.imports-list",
      "web/imports.discard",
      "web/import-review.open-review",
      "web/import-review.change-review-table",
      "web/import-review.commit-bar",
      "web/import-review.discard",
      "web/import-review.post-commit-actions",
      "mobile/mobile-more-page.connect-ai-imports-link",
      "mobile/mobile-imports.imports-list",
      "mobile/mobile-import-review.open-review",
      "mobile/mobile-import-review.change-review-list",
      "mobile/mobile-import-review.commit-bar",
      "mobile/mobile-import-review.discard",
      "mobile/mobile-import-review.saved-import",
    ],
    feature: "connectAi",
    alsoNeeds: "imports",
  },
] as const satisfies ReadonlyArray<HelpArticle>;
