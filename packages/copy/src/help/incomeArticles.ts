import type { HelpArticle } from "./article.js";

export const INCOME_ARTICLES = [
  {
    id: "see-your-take-home-pay",
    topic: "income",
    title: "See your take-home pay",
    answer:
      "Add your salary and Flump estimates what reaches you each month. It takes off tax, National Insurance, pension and student loan.",
    words:
      "salary wage wages net pay payslip paye ni after tax raise bonus earnings job deductions",
    phone: {
      open: { label: "Open Income", path: "/pay" },
      steps: [
        "Open **Income** and select **Edit pay details**.",
        "Choose **How often you are paid** and enter your pay before tax.",
        "Choose where you pay tax, and your **Student loan plan** if you have one.",
        "Add your pension contribution, then select **Save**.",
        "See the monthly figure at the top, and each deduction under **Where your pay goes**.",
      ],
      pictures: {
        1: "The Edit pay details button is marked on the Income page.",
        2: "The yearly salary box is marked in the pay details.",
        5: "The monthly take-home pay is marked at the top of the Income page.",
      },
    },
    web: {
      open: { label: "Open Profile", path: "/app/profile" },
      steps: [
        "Select your picture or initials at the top, then **Profile**. Find **Your age and pay**.",
        "Choose **How often you are paid** and enter your pay before tax.",
        "Under **How we work out your tax**, choose where you pay tax and your **Student loan plan**.",
        "Open **Income** to see the monthly figure, and each deduction under **Where your pay goes**.",
      ],
      pictures: {
        2: "The salary box is marked on the Profile page.",
        4: "The monthly take-home pay is marked above the breakdown on the Income page.",
      },
    },
    questions: [
      {
        question: "Why is it different from my payslip?",
        answer:
          "It is an estimate for a normal month. A bonus, overtime or a different tax code changes what you are paid.",
      },
      {
        question: "Can I see what a pay rise would do?",
        answer:
          "Yes. On the Income page, open **Estimate a change**. Your saved figures stay as they are.",
      },
    ],
    related: ["add-self-assessment-records", "add-a-bill"],
    parts: [
      "web/take-home.hero-and-kpis",
      "web/take-home.pay-bar",
      "web/take-home.scenario-zone",
      "web/profile.age-and-pay",
      "web/profile.tax-basis",
      "mobile/mobile-pay.hero-and-kpis",
      "mobile/mobile-pay.breakdown",
      "mobile/mobile-pay.scenario-zone",
      "mobile/mobile-pay.pay-details-sheet",
    ],
    feature: "pay",
  },
  {
    id: "add-self-assessment-records",
    topic: "income",
    title: "Add income and expenses for Self Assessment",
    answer:
      "Record income outside PAYE, such as self-employment or rent, and its expenses. Flump estimates the tax bill for each tax year.",
    words:
      "self employed tax return hmrc sole trader freelance landlord costs receipt side job dividends",
    phone: {
      open: { label: "Open Self Assessment", path: "/page/tax" },
      steps: [
        "Open **More**, then **Settings**, then **What you use**. Turn on **Self Assessment** if it is off.",
        "Go back to **More** and open **Self Assessment**. The first time, close the short introduction.",
        "Select **Add income or expense** and choose the kind, such as **Self-employed income**.",
        "Type a **Name** and an **Amount**, then choose **How often** and the date.",
        "Add a **Receipt (optional)** if you have one.",
        "Select **Add income** or **Add expense**.",
      ],
      pictures: {
        3: "Self-employed income is marked in the list of kinds.",
        4: "The How often choice is marked in the form for a new record.",
      },
    },
    web: {
      open: { label: "Open Self Assessment", path: "/app/self-assessment" },
      steps: [
        "Select your picture or initials at the top, then **Settings**. Open **What you use** and turn on **Self Assessment** if it is off.",
        "Open **Income**, then **Self Assessment** at the top. The first time, close the short introduction.",
        "Select **Add income or expense** and choose the kind, such as **Self-employed income**.",
        "Type a **Name** and an **Amount**, then choose **How often** and the date.",
        "Add a **Receipt (optional)** if you have one.",
        "Select **Add income** or **Add expense**.",
      ],
      pictures: {
        3: "Self-employed income is marked in the list of kinds of income and expense.",
        4: "The How often box is marked on the Add income form.",
      },
    },
    questions: [
      {
        question: "Does Flump send my tax return?",
        answer: "No. It keeps your records and an estimate. You file your return with HMRC.",
      },
    ],
    related: ["see-your-take-home-pay", "choose-what-you-see"],
    parts: [
      "web/self-assessment.opt-in-gate",
      "web/self-assessment.empty-state",
      "web/self-assessment.headline-or-empty",
      "web/self-assessment.record-dialogs",
      "mobile/mobile-tax.opt-in-gate",
      "mobile/mobile-tax.headline-or-empty",
      "mobile/mobile-tax.record-sheet",
    ],
    feature: "selfAssessment",
  },
] as const satisfies ReadonlyArray<HelpArticle>;
