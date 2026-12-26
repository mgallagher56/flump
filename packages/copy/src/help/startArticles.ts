import type { HelpArticle } from "./article.js";

export const START_ARTICLES = [
  {
    id: "set-up-flump",
    topic: "start",
    title: "Set up Flump",
    answer:
      "Set-up asks about your pay, your housing costs, and your savings and debts. Start with your pay and add the rest later if you like.",
    words:
      "getting started begin new sign up register first time join onboarding wizard start again",
    phone: {
      open: { label: "Open Flump", path: "/onboarding" },
      steps: [
        "Sign in and select **Get started**. Pick what you would like Flump to help with, look through the example pages and select **Start setting up**. Select **Skip** to miss them out.",
        "Under **Your pay**, add **Yearly salary before tax** and choose where you pay tax. Then select **Next**.",
        "Add your housing costs and select **Next**, then do the same for your savings and debts. Select **Skip this step** to leave either one out.",
        "Check your figures, then select **Finish and open Home**.",
      ],
      pictures: {
        2: "The salary box is marked on the first step of set-up.",
        4: "The Finish and open Home button is marked at the end of set-up.",
      },
    },
    web: {
      open: { label: "Open Flump", path: "/app/onboarding" },
      steps: [
        "Sign in and select **Get started**. Pick what you would like Flump to help with, look through the example pages and select **Start setting up**. Select **Skip** to miss them out.",
        "Under **Income**, add **Yearly salary before tax** and choose where you pay tax. Then select **Next**.",
        "Add your housing costs and select **Next**, then do the same for your savings and debts. Select **Skip this step** to leave either one out.",
        "Check your figures, then select **Finish and open Home**.",
      ],
      pictures: {
        2: "The salary box is marked on the Income step of set-up.",
        4: "The Finish and open Home button is marked at the end of set-up.",
      },
    },
    questions: [
      {
        question: "Can I stop part of the way through?",
        answer:
          "Yes. Select **Save and exit**. When you are ready, open Home and select **Finish setting up**.",
      },
      {
        question: "What if I do not pay tax in the UK?",
        answer: "Set-up asks for your **Monthly take-home pay** in place of your salary.",
      },
      {
        question: "Do the figures have to be exact?",
        answer: "No. Ballpark figures are fine, and you can change any of them later.",
      },
    ],
    related: ["add-an-account", "choose-what-you-see", "see-your-take-home-pay"],
    parts: [
      "web/onboarding.step-income",
      "web/onboarding.step-housing",
      "web/onboarding.step-savings-debt",
      "web/onboarding.step-review",
      "mobile/mobile-onboarding.question",
      "mobile/mobile-onboarding.step-income",
      "mobile/mobile-onboarding.step-housing",
      "mobile/mobile-onboarding.step-savings-debt",
      "mobile/mobile-onboarding.step-review",
    ],
  },
  {
    id: "choose-what-you-see",
    topic: "start",
    title: "Choose what you see",
    answer:
      "Turn features on or off to choose what shows in your menu and on Home. Turning one off hides it and deletes nothing.",
    words: "hide remove page menu customise simplify turn off disable enable missing cannot find",
    phone: {
      open: { label: "Open What you use", path: "/page/whatYouUse" },
      steps: [
        "Open **More**, then **Settings**.",
        "Select **What you use**.",
        "Turn each feature on or off. Your choice is saved straight away.",
      ],
      pictures: {
        2: "What you use is marked in the list on the Settings page.",
        3: "The Self Assessment switch is marked on the What you use page.",
      },
    },
    web: {
      open: { label: "Open What you use", path: "/app/settings?tab=what-you-use" },
      steps: [
        "Select your picture or initials at the top, then **Settings**.",
        "Select **What you use**.",
        "Turn each feature on or off. Your choice is saved straight away.",
      ],
      pictures: {
        1: "Settings is marked in the menu under your initials.",
        3: "The Self Assessment switch is marked on the What you use page.",
      },
    },
    questions: [
      {
        question: "What happens to the figures I added?",
        answer: "They are kept. Turn the feature on again and they are still there.",
      },
      {
        question: "Which pages stay on?",
        answer:
          "Everyone keeps four pages. They are the ones for income, budget, savings and accounts.",
      },
    ],
    related: ["set-up-flump", "add-an-account"],
    parts: ["web/settings.what-you-use", "mobile/mobile-more-page.what-you-use"],
  },
  {
    id: "change-the-colour",
    topic: "start",
    title: "Change the colour of Flump",
    answer:
      "With Flump Plus, you can pick the colour of your Flump. Choose one of six, or any colour of your own.",
    words: "color theme appearance look pink blue purple green mint customise personalise wheel",
    phone: {
      open: { label: "Open Preferences", path: "/settings/preferences" },
      steps: [
        "Open **More**, then **Settings**, then **Preferences**.",
        "Under **Colour**, choose a colour. It is saved straight away.",
        "For any other colour, choose **Your own**. Move the wheel or the sliders, then select **Use this colour**.",
      ],
    },
    web: {
      open: { label: "Open Settings", path: "/app/settings" },
      steps: [
        "Select your picture or initials at the top, then **Settings**.",
        "Under **Colour**, choose a colour. It is saved straight away.",
        "For any other colour, choose **Your own**. Move the wheel or the sliders, then select **Use this colour**.",
      ],
    },
    questions: [
      {
        question: "Why have my charts not changed?",
        answer: "Charts keep their own colours, so each kind of account looks the same everywhere.",
      },
      {
        question: "Why does my colour look lighter or darker than the one I picked?",
        answer: "Flump changes how light it is where it needs to, so you can read every word.",
      },
      {
        question: "What happens if my Flump Plus ends?",
        answer:
          "Flump goes back to mint. Your colour is kept, and it comes back if you have Flump Plus again.",
      },
    ],
    related: ["choose-what-you-see"],
    parts: ["web/settings.app-colour-setting", "mobile/mobile-settings-preferences.colour"],
    feature: "appColours",
    alsoNeeds: "plus",
  },
] as const satisfies ReadonlyArray<HelpArticle>;
