import type { HelpArticle } from "./article.js";

export const SAVINGS_ARTICLES = [
  {
    id: "set-a-savings-goal",
    topic: "savings",
    title: "Set a savings goal",
    answer:
      "Add a goal to a savings or investment account on the Savings page. Flump estimates when you could reach it from the balance, monthly saving and interest rate.",
    words: "target holiday deposit car wedding save up aim progress",
    phone: {
      open: { label: "Open Savings", path: "/page/savings" },
      steps: [
        "Open **More**, then **Savings**, and find **Your goals**. It shows once you have a savings or investment account.",
        "Select **Add a goal**.",
        "Answer **What are you saving for?** and enter the **Amount**.",
        "Add a date under **By when (optional)** if you have one in mind.",
        "If you have more than one account, choose it under **Saving in**.",
        "Select **Save goal**.",
      ],
    },
    web: {
      open: { label: "Open Savings", path: "/app/savings" },
      steps: [
        "Open **Savings** and find **Your goals**. It shows once you have a savings or investment account.",
        "Select **Add a goal**.",
        "Answer **What are you saving for?** and enter the **Amount**.",
        "Add a date under **By when (optional)** if you have one in mind.",
        "If you have more than one account, choose it under **Saving in**.",
        "Select **Save goal**.",
      ],
    },
    questions: [
      {
        question: "Can I change or remove a goal?",
        answer:
          "Yes. Select **Change** or **Remove** under the goal. Removing a goal leaves your account and its balance as they are.",
      },
      {
        question: "Can one account have more than one goal?",
        answer: "Yes. Each goal has its own amount and date.",
      },
    ],
    related: ["add-an-account", "update-a-balance"],
    parts: [
      "web/savings.savings-goals",
      "web/account-detail.savings-goals",
      "mobile/mobile-savings.savings-goals",
      "mobile/mobile-account-detail.savings-goals",
    ],
    feature: "savings",
    alsoNeeds: "savingsGoals",
  },
  {
    id: "add-a-pension-pot",
    topic: "savings",
    title: "Add a pension pot",
    answer:
      "Add each pension on the Pension page with its value today. Past pots from old jobs can go in too.",
    words:
      "sipp workplace private personal old employer nest provider retirement contribution value",
    phone: {
      open: { label: "Open Pension", path: "/page/pension" },
      steps: [
        "Open **More**, then **Pension**.",
        "Select **Add pension pot**. Once you have a pot, it is behind the round plus button.",
        "Type a **Name**, such as the provider's.",
        "Enter the **Balance** from your latest statement or your provider's website.",
        "Under **Pot status**, choose **Current pot** if you still pay in, or **Past pot** if not.",
        "Select **Add account**.",
      ],
    },
    web: {
      open: { label: "Open Pension", path: "/app/pension" },
      steps: [
        "Open **Pension** and select **Add pension pot**. On a small screen, once you have a pot, it is behind the round plus button.",
        "Type the **Pot or provider name**.",
        "Under **Pot status**, choose **Current pot** if you still pay in, or **Past pot** if not.",
        "Enter the **Current value** from your latest statement or your provider's website.",
        "Select **Add pot**.",
      ],
    },
    questions: [
      {
        question: "Where do I enter what comes out of my salary?",
        answer:
          "If you have a salary, use **Salary and contributions** on the Pension page. The pot's own form only asks for extra payments made straight into it.",
      },
      {
        question: "Why is my pension not in my net worth?",
        answer: "Pensions count towards your net worth once you turn them on in Settings.",
      },
    ],
    related: ["plan-your-retirement", "add-an-account"],
    parts: [
      "web/pension.pot-dialog",
      "web/pension.empty-state",
      "web/pension.pots-list",
      "mobile/mobile-pension.empty-state",
      "mobile/mobile-pension.details",
    ],
    feature: "pension",
  },
  {
    id: "plan-your-retirement",
    topic: "savings",
    title: "Plan your retirement",
    answer:
      "Enter when you want to retire and what you want to spend each year. Flump compares that target with an estimate of your income in retirement.",
    words: "retire age target income state pension forecast how much enough stop work later life",
    phone: {
      open: { label: "Open Retirement", path: "/page/retirement" },
      steps: [
        "Open **More**, then **Retirement**.",
        "If the page asks, select **Add your year of birth**. Save it, then go back to Retirement.",
        "If **Your plan details** is closed, open it. Enter your **Retirement age**.",
        "In the next box, enter the age you want your money to last until.",
        "Set your yearly target. Choose **Typed figure** to enter an amount, or **From budget lines** to build it from your budget.",
        "Enter your **State Pension age**, and your forecast or qualifying years. Without them, the estimate leaves the State Pension out.",
        "Select **Save plan**.",
      ],
    },
    web: {
      open: { label: "Open Retirement", path: "/app/retirement" },
      steps: [
        "Open **Retirement**.",
        "If the page asks, select **Add your year of birth**. Save it, then go back to Retirement.",
        "If **Your plan details** is closed, open it. Enter your **Retirement age**.",
        "In the next box, enter the age you want your money to last until.",
        "Set your yearly target. Choose **Typed figure** to enter an amount, or **From budget lines** to build it from your budget.",
        "Enter your **State Pension age**, and your forecast or qualifying years. Without them, the estimate leaves the State Pension out.",
        "Select **Save plan**.",
      ],
    },
    questions: [
      {
        question: "Does the estimate include my State Pension?",
        answer:
          "Only once you enter your State Pension age and either your forecast or your qualifying years. The page links to GOV.UK, where you can check your State Pension age.",
      },
      {
        question: "Can I try a different age without changing my plan?",
        answer:
          "Yes. Open **Show estimate: change your plan** once your plan is saved. Your saved plan stays as it is.",
      },
      {
        question: "Is it a prediction?",
        answer:
          "No. It is an estimate in today's prices, and you can change the growth and inflation rates behind it.",
      },
    ],
    related: ["add-a-pension-pot"],
    parts: [
      "web/retirement.plan-details",
      "web/retirement.what-if-zone",
      "mobile/mobile-retirement.plan-details",
      "mobile/mobile-retirement.scenario-zone",
    ],
    feature: "retirement",
  },
] as const satisfies ReadonlyArray<HelpArticle>;
