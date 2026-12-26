import type { HelpArticle } from "./article.js";

export const BUDGET_ARTICLES = [
  {
    id: "add-a-bill",
    topic: "budget",
    title: "Add a bill or a regular cost",
    answer:
      "Open Edit budget, choose the category and add the cost with how often you pay it. What is left over each month updates.",
    words:
      "direct debit standing order subscription rent expense outgoing spending payment council tax phone gym",
    phone: {
      open: { label: "Open Budget", path: "/budget" },
      steps: [
        "Open **Budget** and select **Edit budget**.",
        "Find the category and select its add button, such as **Add to bills**.",
        "Type a **Name** and an **Amount**, then choose **How often** you pay it.",
        "Turn **Essential spending** on if you would keep paying it whatever happens, or off if not.",
        "Select **Save**, then **Finish editing**.",
      ],
      pictures: {
        1: "The Edit budget button is marked on the Budget page.",
        2: "The Add to bills button is marked under the list of bills.",
        3: "The Amount box is marked in the form for a new bill.",
      },
    },
    web: {
      open: { label: "Open Budget", path: "/app/budget" },
      steps: [
        "Open **Budget** and select **Edit budget**.",
        "Find the category and select its add button, such as **Add to bills**.",
        "Type a name and an amount, then choose how often you pay it.",
        "Turn **Essential** on if you would keep paying it whatever happens, or off if not.",
        "Select **Add**, then **Finish editing**.",
      ],
      pictures: {
        1: "The Edit budget button is marked on the Budget page.",
        2: "The Add to bills button is marked while the budget is being edited.",
        3: "The name of a new bill called Gym is marked while it is being added.",
      },
    },
    questions: [
      {
        question: "My budget is empty. Where do I start?",
        answer:
          "Open Budget, select **Add common budget items** and tick what you pay for. Once you have added some, Edit budget appears.",
      },
      {
        question: "Can I see what comes out of my account when?",
        answer:
          "Yes. On the website, open Edit budget, select **Set payment dates** and choose a date for each cost. In the phone app, open the cost to choose its date. Budget then lists this month's costs under **What comes out when**. Weekly costs have no payment date, and nor does a yearly cost with no month set.",
      },
      {
        question: "Can I add my own category?",
        answer:
          "Yes. Select **Add category** in Edit budget, then type a name or choose a suggested one.",
      },
      {
        question: "Does Flump take the payment?",
        answer: "No. Flump holds your figures and does not move any money.",
      },
    ],
    related: ["change-your-breathing-room", "see-your-take-home-pay"],
    parts: [
      "web/budget.editor",
      "web/budget.payments",
      "web/budget.add-category-modal",
      "mobile/mobile-budget.editor",
      "mobile/mobile-budget.payments",
      "mobile/mobile-budget.entry-form",
      "mobile/mobile-budget.add-category",
    ],
    feature: "budget",
  },
  {
    id: "change-your-breathing-room",
    topic: "budget",
    title: "See and change your breathing room",
    answer:
      "Breathing room is an estimate of how long your savings would cover the essentials. You choose the spending and accounts it counts.",
    words: "emergency fund rainy day runway cushion buffer safety net lose job redundancy months",
    phone: {
      open: { label: "Open Budget", path: "/budget" },
      steps: [
        "Open **Budget**, then open **How long your money lasts**.",
        "Select the pencil, **Edit breathing room**.",
        "Choose the **Essential spending it covers** and the **Accounts it draws on**.",
        "Choose any **Income you would keep** if your pay stopped, then select **Done**.",
      ],
      pictures: {
        2: "The pencil is marked beside How long your money lasts.",
        3: "An account is marked in the list of accounts it draws on.",
      },
    },
    web: {
      open: { label: "Open Budget", path: "/app/budget" },
      steps: [
        "Open **Budget**, then open **How long your money lasts**.",
        "Select the pencil, **Edit breathing room**.",
        "Choose the **Essential spending it covers** and the **Accounts it draws on**.",
        "Choose any **Income you would keep** if your pay stopped. Each change is saved as you make it.",
      ],
      pictures: {
        2: "The pencil is marked on the right of the How long your money lasts heading.",
        3: "The Current account choice is marked under Accounts it draws on.",
      },
    },
    questions: [
      {
        question: "Why is there no pencil?",
        answer:
          "There is nothing to work out yet. Add your essential spending in Budget. If a line says **Not set**, fill it in too.",
      },
      {
        question: "Which accounts can it draw on?",
        answer: "Your current, savings and investment accounts. Pensions are not counted.",
      },
      {
        question: "Why can I not turn off my housing or debt payments?",
        answer: "They are essential spending, so they are counted for everyone.",
      },
    ],
    related: ["add-a-bill", "add-an-account"],
    parts: [
      "web/budget.breathing-room",
      "web/budget.breathing-room-choices",
      "mobile/mobile-budget.breathing-room",
      "mobile/mobile-budget.breathing-room-choices",
    ],
    feature: "budget",
  },
] as const satisfies ReadonlyArray<HelpArticle>;
