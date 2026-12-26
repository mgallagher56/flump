import type { HelpArticle } from "./article.js";

export const YOU_ARTICLES = [
  {
    id: "download-your-data",
    topic: "you",
    title: "Download your data",
    answer:
      "You can download a copy of your Flump data at any time. Choose a spreadsheet or one full file.",
    words: "export backup back up csv excel xlsx json gdpr copy save print",
    phone: {
      open: { label: "Open Data", path: "/settings/data" },
      steps: [
        "Open **More**, then **Settings**, then **Data**.",
        "Under **Download your data**, choose **Spreadsheet** or **All your data**.",
        "Choose where to save or send the file.",
      ],
      pictures: {
        2: "The Spreadsheet button is marked on the Data page.",
      },
    },
    web: {
      open: { label: "Open Data", path: "/app/settings?tab=data" },
      steps: [
        "Select your picture or initials at the top, then **Settings**. Open **Data**.",
        "Select **Download spreadsheet** for a spreadsheet, or **Download your data** for one full file.",
      ],
      pictures: {
        2: "The Download spreadsheet button is marked on the Data page in Settings.",
      },
    },
    questions: [
      {
        question: "What is in each one?",
        answer:
          "The spreadsheet leaves out your receipt files. The full file holds all your data in a format other software can read.",
      },
      {
        question: "Is the file protected?",
        answer: "No. Anyone you share it with can read your figures.",
      },
    ],
    related: ["delete-your-account"],
    parts: ["web/settings.data-export", "mobile/mobile-settings-data.export"],
  },
  {
    id: "change-your-email",
    topic: "you",
    title: "Change your email address",
    answer:
      "Change the email you sign in with from Profile. We send a code to the new address to check that it is yours.",
    words: "login sign in username address moved work email old new contact",
    phone: {
      open: { label: "Open Change email", path: "/settings/change-email" },
      steps: [
        "Open **More**, then **Profile**, and select **Change email**.",
        "Type your **New email address** and select **Send code**.",
        "Enter the **Code from the email** and select **Change email**.",
      ],
      pictures: {
        1: "The Change email button is marked under the account email in Profile.",
        2: "The Send code button is marked under the new email address.",
      },
    },
    web: {
      open: { label: "Open Profile", path: "/app/profile" },
      steps: [
        "Select your picture or initials at the top, then **Profile**.",
        "Select **Change email**.",
        "Type your **New email address** and select **Send code**.",
        "Enter the **Code from the email** and select **Change email**.",
      ],
      pictures: {
        2: "The Change email button is marked on the Profile page.",
        3: "The Send code button is marked on the Change your email form.",
      },
    },
    questions: [
      {
        question: "The code has not arrived. What can I do?",
        answer:
          "It can take a minute, so check your junk folder too. Select **Use another address** if the first one had a typing error.",
      },
      {
        question: "What if I sign in with Google, Apple or Microsoft?",
        answer: "Your account with them needs to have the new address too.",
      },
    ],
    related: ["use-app-lock", "delete-your-account"],
    parts: ["web/profile.profile-details", "mobile/mobile-settings-change-email.change-email"],
  },
  {
    id: "use-app-lock",
    topic: "you",
    title: "Open the app when it is locked",
    answer:
      "The phone app locks itself. It asks for your PIN, face or fingerprint when you open it, and after a minute away.",
    words:
      "face id touch id fingerprint pin passcode forgot change security locked out screenshot turn off lock",
    phone: {
      open: { label: "Open Security", path: "/settings/security" },
      steps: [
        "Type the 6 digits you chose when you signed in.",
        "If you use your face or fingerprint, your phone asks for it first. Cancel that to type your PIN.",
      ],
    },
    questions: [
      {
        question: "Can I turn it off?",
        answer: "No. It is on for everyone, because the app shows your money.",
      },
      {
        question: "What if I forget my PIN?",
        answer:
          "Select **Forgotten your PIN?** and sign in again. You can then choose a new one. Nothing you have saved in Flump is lost.",
      },
      {
        question: "How do I change my PIN?",
        answer: "Open **More**, then **Profile**, then **Security**, and select **Change PIN**.",
      },
      {
        question: "Can I start or stop using my face or fingerprint?",
        answer:
          "To start, change your PIN, and Flump then asks if you want it. To stop, select **Forgotten your PIN?** when Flump is locked and sign in again. Choose a PIN, then select **Not now**.",
      },
      {
        question: "Can I hide my figures as well?",
        answer:
          "Yes. In Settings, open the page for this phone and turn on **Hide amounts**. It hides the figures on Home and Accounts.",
      },
    ],
    related: ["change-your-email", "download-your-data"],
    parts: [
      "mobile/mobile-settings-security.app-lock",
      "mobile/mobile-settings-change-pin.change-pin",
      "mobile/mobile-settings-phone.hide-amounts",
    ],
  },
  {
    id: "stay-signed-in",
    topic: "you",
    title: "Stay signed in, or sign out everywhere",
    answer:
      "The website signs you out after 15 minutes without use, about a minute after you close it, and after 12 hours at most. You can turn this off for a browser that only you use.",
    words:
      "logged out log in again timeout session expired automatic remember me shared computer lost phone stolen password change",
    web: {
      open: { label: "Open Security", path: "/app/profile#settings-security" },
      steps: [
        "Select your picture or initials at the top, then **Profile**. Go to **Security**.",
        "Turn on **Keep me signed in on this browser**. Turn it off again to go back to being signed out.",
        "Select **Sign out everywhere** to end your sign-in on every browser and phone.",
      ],
    },
    questions: [
      {
        question: "Does Flump warn me first?",
        answer:
          "Yes. A message shows a minute before, so you can stay signed in. It cannot warn you when you close the page.",
      },
      {
        question: "I used a shared computer and did not sign out. What can I do?",
        answer:
          "Select **Sign out everywhere** in any browser. The other computer can take a few minutes to sign out.",
      },
      {
        question: "How do I change my password?",
        answer:
          "Select **Change password** in **Security**. We email you a link to choose a new one.",
      },
      {
        question: "Does the phone app sign me out too?",
        answer: "No. It locks instead, and asks for your PIN, face or fingerprint.",
      },
    ],
    related: ["use-app-lock", "change-your-email"],
    parts: ["web/profile.security"],
  },
  {
    id: "delete-your-account",
    topic: "you",
    title: "Delete your Flump account",
    answer:
      "Deleting your account removes your sign-in and all your data. It cannot be undone, and you are signed out straight away.",
    words: "close cancel leave erase remove quit gdpr forget unsubscribe stop using",
    phone: {
      open: { label: "Open Data", path: "/settings/data" },
      steps: [
        "To keep a copy, download your data first.",
        "Open **More**, then **Settings**, then **Data**.",
        "Select **Delete account** and read what is deleted.",
        "Type **DELETE**, then select **Delete my account**.",
      ],
      pictures: {
        3: "The Delete account button is marked on the Data page.",
        4: "The Delete my account button is marked under the box where you type DELETE.",
      },
    },
    web: {
      open: { label: "Open Data", path: "/app/settings?tab=data" },
      steps: [
        "To keep a copy, download your data first.",
        "Select your picture or initials at the top, then **Settings**. Open **Data**.",
        "Select **Delete account** and read what is deleted.",
        "Type **DELETE**, then select **Delete my account**.",
      ],
      pictures: {
        3: "The Delete account button is marked on the Data page in Settings.",
        4: "The Delete my account button is marked on the last check before deleting.",
      },
    },
    questions: [
      {
        feature: "plus",
        question: "Does this cancel Flump Plus?",
        answer:
          "If you bought Flump Plus in the App Store or Google Play, cancel it there too. Deleting your account does not cancel it.",
      },
      {
        question: "Can I clear my figures and keep my account?",
        answer:
          "Yes. Choose **Delete financial data** on the same page. Your sign-in stays, and you set up Flump again.",
      },
      {
        question: "Does Flump keep anything?",
        answer:
          "We keep a short record that an account was deleted, with no personal details, for 24 months.",
      },
    ],
    related: ["download-your-data", "close-an-account"],
    parts: [
      "web/settings.delete-account",
      "web/settings.reset-financial-data",
      "mobile/mobile-settings-data.delete",
      "mobile/mobile-settings-delete-account.confirm",
    ],
  },
] as const satisfies ReadonlyArray<HelpArticle>;
