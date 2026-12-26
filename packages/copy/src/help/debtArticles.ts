import type { HelpArticle } from "./article.js";

export const DEBT_ARTICLES = [
  {
    id: "add-a-card-or-loan",
    topic: "debt",
    title: "Add a credit card or loan",
    answer:
      "Add what you owe on the Cards and loans page. With its rate and minimum payment, Flump estimates when it could be paid off.",
    words: "debt owe borrow apr minimum payment car finance bnpl klarna overdraft interest 0%",
    phone: {
      open: { label: "Open Cards and loans", path: "/page/debt" },
      steps: [
        "Open **More**, then **Cards and loans**.",
        "Select **Add a debt**. Once you have a debt, it is behind the round plus button.",
        "Type a **Name** and check the **Account type**. Choose **Loan** for a loan or car finance.",
        "Enter the **Amount owed** as it is today.",
        "Add the **Interest rate (APR) (optional)** and **Minimum payment each month (optional)** if you know them.",
        "Select **Add account**.",
      ],
    },
    web: {
      open: { label: "Open Cards and loans", path: "/app/debt" },
      steps: [
        "Open **Cards and loans** and select **Add a debt**. On a small screen, once you have a debt, it is behind the round plus button.",
        "Type the **Name of the debt** and choose its **Type**.",
        "Enter the **Balance you owe** as it is today.",
        "Add the **Interest rate (APR) (optional)** and **Minimum payment each month (optional)** if you know them.",
        "Select **Add debt**.",
      ],
    },
    questions: [
      {
        question: "What if I do not know the rate or the minimum payment?",
        answer:
          "Leave them blank and add them later. The debt-free date shows once every debt has its rate.",
      },
      {
        question: "Where does my overdraft go?",
        answer:
          "On the current account it belongs to. Edit that account in Accounts to add its limit and rate.",
      },
    ],
    related: ["set-a-paid-off-by-month", "add-your-mortgage", "update-a-balance"],
    parts: [
      "web/debt.debt-dialog",
      "web/debt.empty-state",
      "web/debt.debts-list",
      "mobile/mobile-debt.empty-state",
      "mobile/mobile-debt.list",
    ],
    feature: "debt",
  },
  {
    id: "set-a-paid-off-by-month",
    topic: "debt",
    title: "Choose a month to be paid off by",
    answer:
      "Pick a month for a card, loan or mortgage on its own page. If its interest rate is saved, Flump estimates the monthly payment it takes.",
    words: "goal clear debt free date target finish early overpay deadline sooner",
    phone: {
      open: { label: "Open Cards and loans", path: "/page/debt" },
      steps: [
        "Open **More**, then **Cards and loans**.",
        "Under the debt, select **Set a month to finish by**.",
        "Select **Set a month**, then choose the **Month** and **Year**.",
        "Select **Save month**.",
      ],
    },
    web: {
      open: { label: "Open Cards and loans", path: "/app/debt" },
      steps: [
        "Open **Cards and loans**.",
        "Under the debt, select **Set a month to finish by**.",
        "Select **Set a month**, then choose the **Month** and **Year**.",
        "Select **Save month**.",
      ],
    },
    questions: [
      {
        question: "How do I do this for a mortgage?",
        answer: "Open Accounts, select the mortgage and find **Paid off by** on its page.",
        feature: "mortgage",
      },
      {
        question: "Does this change my payment?",
        answer: "No. It is an estimate, and your saved payment stays as it is.",
      },
      {
        question: "Can I change or remove the month?",
        answer: "Yes. Select **Change month** or **Remove** under **Paid off by**.",
      },
    ],
    related: ["add-a-card-or-loan", "add-your-mortgage"],
    parts: [
      "web/account-detail.payoff-goal",
      "web/debt.debts-list",
      "mobile/mobile-account-detail.payoff-goal",
      "mobile/mobile-debt.list",
    ],
    feature: "debt",
    alsoNeeds: "savingsGoals",
  },
  {
    id: "add-your-mortgage",
    topic: "debt",
    title: "Add your mortgage",
    answer:
      "Add your mortgage and what your home is worth in one form on the Mortgage page. With its rate and the years left, the page estimates your payment.",
    words: "home loan house flat property ltv loan to value fixed rate term buy to let equity",
    phone: {
      open: { label: "Open Mortgage", path: "/page/mortgage" },
      steps: [
        "Open **More**, then **Mortgage**, and select **Add a mortgage** or **Add mortgage account**.",
        "Type a **Name** for the property. Add **What it is worth (optional)** to see your loan to value.",
        "Leave **There is a mortgage on it** on.",
        "Enter the **Amount owed** on the mortgage.",
        "Add the interest rate, monthly payment and years left if you know them.",
        "Select **Add account**.",
      ],
    },
    web: {
      open: { label: "Open Mortgage", path: "/app/mortgage" },
      steps: [
        "Open **Mortgage** and select **Add a mortgage** or **Add mortgage account**.",
        "Type a **Name** for the property. Add **What it is worth (optional)** to see your loan to value.",
        "Leave **There is a mortgage on it** on.",
        "Enter the **Amount owed** on the mortgage.",
        "Add the interest rate, monthly payment and years left if you know them.",
        "Select **Add account**.",
      ],
    },
    questions: [
      {
        question: "How do I change the details later?",
        answer:
          "On the Mortgage page, select **Edit** beside **Your details**. If the rate or years left are missing, select **Add mortgage details** instead.",
      },
      {
        question: "How do I add a second mortgage?",
        answer:
          "Add it on the Accounts page. Choose **Home or property** as the account type, then turn on **There is a mortgage on it**.",
      },
    ],
    related: ["set-a-paid-off-by-month", "add-an-account"],
    parts: [
      "web/mortgage.add-account-dialog",
      "web/mortgage.empty-or-partial-state",
      "web/mortgage.edit-dialog",
      "web/mortgage.details-summary",
      "mobile/mobile-mortgage.empty-or-partial-state",
      "mobile/mobile-mortgage.edit-form",
      "mobile/mobile-mortgage.details",
    ],
    feature: "mortgage",
  },
] as const satisfies ReadonlyArray<HelpArticle>;
