import type { HelpArticle } from "./article.js";

export const ACCOUNTS_ARTICLES = [
  {
    id: "add-an-account",
    topic: "accounts",
    title: "Add an account",
    answer:
      "Add your bank accounts, savings, pensions, property and debts on the Accounts page. Pensions count towards your net worth once you turn them on in Settings.",
    words:
      "new bank savings account create isa credit card loan mortgage house car asset balance link connect",
    phone: {
      open: { label: "Open Accounts", path: "/accounts" },
      steps: [
        "Open **More**, then **Accounts**.",
        "Select **Add account**. Once you have an account, it is behind the round plus button.",
        "Type a **Name** and choose the **Account type**.",
        "Enter the **Balance** as it is today. For a debt, enter the **Amount owed**.",
        "Leave **I already had this money before this month** on, unless the money is new. For a debt or a home, the switch asks if you already owed or owned it.",
        "Select **Add account**.",
      ],
      pictures: {
        2: "The Add account button is marked on the Accounts page.",
        5: "The switch for money you already had is marked in the account form.",
      },
    },
    web: {
      open: { label: "Open Accounts", path: "/app/accounts" },
      steps: [
        "Open **Accounts** and select **Add account**. On a small screen, it is behind the round plus button.",
        "Type a **Name** and choose the **Account type**.",
        "Enter the **Balance** as it is today. For a debt, enter the **Amount owed**.",
        "Leave **I already had this money before this month** on, unless the money is new. For a debt or a home, the switch asks if you already owed or owned it.",
        "Select **Add account**.",
      ],
      pictures: {
        1: "The Add account button is marked on the Accounts page.",
        4: "The switch about earlier months is marked on the Add account form.",
      },
    },
    questions: [
      {
        question: "What does the switch about earlier months change?",
        answer:
          "When it is on, the balance counts in your earlier months too, so your net worth does not jump. Turn it off for new money, such as a bonus.",
      },
    ],
    related: ["do-your-monthly-check-in", "close-an-account"],
    parts: [
      "web/accounts.add-account-dialog",
      "web/accounts.empty-state",
      "mobile/mobile-account-add.add-account-form",
      "mobile/mobile-accounts.empty-state",
    ],
    feature: "accountsList",
  },
  {
    id: "do-your-monthly-check-in",
    topic: "accounts",
    title: "Do your monthly check-in",
    answer:
      "Once a month, go through your accounts and update each balance or keep it as it is. Flump then shows what changed.",
    words: "refresh update balances figures monthly routine reminder record month snapshot",
    phone: {
      open: { label: "Open the check-in", path: "/check-in" },
      steps: [
        "When your check-in is due, select **Start monthly check-in** on Home.",
        "Type the new balance and select **Update**, or select **No change** to keep it.",
        "Carry on through your accounts. Each one saves as you go.",
        "When every account is done, read **What changed**, then select **Done**.",
      ],
      pictures: {
        1: "The Start monthly check-in button is marked at the top of Home.",
        2: "The Update button is marked under the new balance.",
      },
    },
    web: {
      open: { label: "Open Home", path: "/" },
      steps: [
        "When your check-in is due, select **Start monthly check-in** on Home.",
        "Type the new balance and select **Update**, or select **No change** to keep it.",
        "Carry on through your accounts. Each one saves as you go.",
        "When every account is done, read **What changed**, then select **Done**.",
      ],
      pictures: {
        1: "The Start monthly check-in button is marked on Home.",
        2: "The Update button is marked beside a new balance in the check-in.",
      },
    },
    questions: [
      {
        question: "Can I stop and finish later?",
        answer: "Yes. The balances you updated are saved, and Home shows **Continue check-in**.",
      },
      {
        question: "I cannot see it on Home. Where is it?",
        answer:
          "Add an account first. Home then shows it until your first check-in is done. After that, it comes back on your check-in day each month.",
      },
      {
        question: "Can I choose the day?",
        answer:
          "Yes. Choose your **Check-in day** in Settings. On your phone it is under Preferences, and on the website it is under General.",
      },
    ],
    related: ["add-an-account", "close-an-account"],
    parts: [
      "web/dashboard.check-in-row",
      "web/accounts.check-in-sheet",
      "web/history.check-in-sheet",
      "web/settings.check-in-day",
      "mobile/check-in.cards",
      "mobile/check-in.summary",
    ],
    feature: "checkIn",
  },
  {
    id: "update-a-balance",
    topic: "accounts",
    title: "Update a balance",
    answer:
      "Open the account and type its new balance. You can do this at any time, without waiting for your check-in.",
    words: "change edit correct wrong amount owed figure paid money in out today",
    phone: {
      open: { label: "Open Accounts", path: "/accounts" },
      steps: [
        "Open **More**, then **Accounts**, and select the account.",
        "Select **Update balance**. For a debt, select **Update amount owed**.",
        "Type the new figure, then select **Save**.",
      ],
    },
    web: {
      open: { label: "Open Accounts", path: "/app/accounts" },
      steps: [
        "Open **Accounts** and select the account.",
        "Select **Update balance**. For a debt, select **Update amount owed**.",
        "Type the new figure, then select **Save**.",
      ],
    },
    questions: [
      {
        question: "Can I correct a balance from an earlier month?",
        answer:
          "Yes. Open your net worth history and select **Add earlier months**. Choose the month and type the right balance over the old one.",
        feature: "netWorthHistory",
      },
    ],
    related: ["do-your-monthly-check-in", "add-earlier-months"],
    parts: [
      "web/account-detail.quick-balance-update",
      "mobile/mobile-account-detail.quick-balance-update",
    ],
    feature: "accountsList",
  },
  {
    id: "add-earlier-months",
    topic: "accounts",
    title: "Add balances from earlier months",
    answer:
      "Add the balances you had in past months to fill in your net worth history. You can go back as far as January 2000.",
    words: "history past old backfill previous year chart graph net worth over time spreadsheet",
    phone: {
      open: { label: "Open Net worth history", path: "/accounts/history" },
      steps: [
        "Open **More**, then **Accounts**, and select **See how it has changed**.",
        "Select **Add earlier months**.",
        "Choose the **Month** and **Year**.",
        "Type the balance each account had then. Leave an account empty to skip it.",
        "Select **Save balances**. The form moves on to another month, so you can carry on.",
        "Select **Done** when you have finished.",
      ],
    },
    web: {
      open: { label: "Open Net worth history", path: "/app/accounts/history" },
      steps: [
        "Open **Accounts** and select **See how it has changed**.",
        "Select **Add earlier months**.",
        "Choose the **Month** and **Year**.",
        "Type the balance each account had then. Leave an account empty to skip it.",
        "Select **Save balances**. The form moves on to another month, so you can carry on.",
        "Select **Done** when you have finished.",
      ],
    },
    questions: [
      {
        question: "What if a month already has balances?",
        answer:
          "The form says so. Saving replaces the ones you type and leaves the empty ones as they are.",
      },
    ],
    related: ["update-a-balance", "do-your-monthly-check-in"],
    parts: [
      "web/history.empty-state",
      "web/history.check-in-sheet",
      "web/history.history-chart",
      "mobile/mobile-net-worth-history.earlier-month-sheet",
      "mobile/mobile-net-worth-history.empty-state",
    ],
    feature: "netWorthHistory",
    alsoNeeds: "accountsList",
  },
  {
    id: "close-an-account",
    topic: "accounts",
    title: "Close an account",
    answer:
      "Closing sets the account's balance to zero today and keeps its past months in your net worth history.",
    words: "delete remove archive old bank switched reopen finished paid off sold",
    phone: {
      open: { label: "Open Accounts", path: "/accounts" },
      steps: [
        "Open **More**, then **Accounts**, and select the account.",
        "Select **Close account**.",
        "Read what changes, then select **Close account** again.",
      ],
      pictures: {
        2: "The Close account button is marked at the end of the account's page.",
      },
    },
    web: {
      open: { label: "Open Accounts", path: "/app/accounts" },
      steps: [
        "Open **Accounts** and select the account.",
        "Select **Close account**.",
        "Read what changes, then select **Close account** again.",
      ],
      pictures: {
        2: "The Close account button is marked at the end of the account's page.",
        3: "The Close account button is marked on the question about closing the account.",
      },
    },
    questions: [
      {
        question: "Can I open it again?",
        answer:
          "Yes. Open **Closed accounts** under your list of accounts and select **Reopen**. It starts again from zero.",
      },
      {
        question: "What happens to a budget line linked to it?",
        answer: "The line goes to zero and is no longer linked to the account.",
      },
      {
        question: "How is this different from deleting it?",
        answer:
          "Deleting an account takes its past months out of your net worth history too. It cannot be undone.",
      },
    ],
    related: ["add-an-account", "do-your-monthly-check-in"],
    parts: [
      "web/account-detail.close-account",
      "web/accounts.closed-accounts",
      "mobile/mobile-account-detail.close-account",
      "mobile/mobile-accounts.closed-accounts",
    ],
    feature: "accountsList",
  },
] as const satisfies ReadonlyArray<HelpArticle>;
