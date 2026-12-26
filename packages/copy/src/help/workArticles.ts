import type { HelpArticle } from "./article.js";

export const WORK_ARTICLES = [
  {
    id: "log-your-work",
    topic: "work",
    title: "Log your work",
    answer:
      "Record the hours you work and your hourly rate. You can also run a timer and save the time from it.",
    words: "timesheet hours freelance self employed track time stopwatch client job rate",
    phone: {
      open: { label: "Open Work log", path: "/page/invoicing" },
      steps: [
        "Open **More**, then **Work log and invoicing**. If it is not there, turn it on in **Settings**, under **What you use**.",
        "Select **Log work**.",
        "Choose the **Date worked** and type a **Work description**.",
        "Add the **Client name (optional)** and the **Hours worked**.",
        "Check the hourly rate. Your default rate is filled in once you have saved one.",
        "Select **Add work entry**.",
      ],
    },
    web: {
      open: { label: "Open Work log", path: "/app/invoicing" },
      steps: [
        "Open **Income**, then **Work log and invoicing** at the top. If it is not there, turn it on in **Settings**, under **What you use**.",
        "Select **Log work**.",
        "Choose the **Date worked** and type a **Work description**.",
        "Add the **Client name (optional)** and the **Hours worked**.",
        "Check the hourly rate. Your default rate is filled in once you have saved one.",
        "Select **Add work entry**.",
      ],
    },
    questions: [
      {
        question: "How do I use the timer?",
        answer:
          "Select **Start timer** and say what you are working on. When you finish, select **Stop and save** to add the time to your work log.",
      },
      {
        question: "Does the timer keep running if I close Flump?",
        answer: "Yes. It runs until you stop it or discard it.",
      },
      {
        question: "How do I save a default hourly rate?",
        answer:
          "Open the invoicing settings on the same page. Enter your default hourly rate, then select **Save invoicing settings**.",
      },
    ],
    related: ["create-an-invoice", "add-self-assessment-records"],
    parts: ["web/invoicing.work-log-panel", "mobile/mobile-invoicing.workspace"],
    feature: "workLog",
  },
  {
    id: "create-an-invoice",
    topic: "work",
    title: "Create an invoice",
    answer:
      "Turn logged work into a numbered invoice. Flump does not send it to your client, so save it as a PDF and send it yourself.",
    words: "bill client send pdf print email freelance vat number customer charge",
    phone: {
      open: { label: "Open Work log", path: "/page/invoicing" },
      steps: [
        "Open **More**, then **Work log and invoicing**. Log the work first if you have not done so.",
        "Select **Create invoice**, then tick the work under **Work to bill**.",
        "Check the **Client name** and **Issue date**. Add an address, VAT rate or payment notes if you need them.",
        "Select **Create draft invoice**. The invoice shows in the list of invoices as a draft.",
        "Select **Preview invoice** to check it. When it is right, close the preview and select **Issue invoice**.",
        "Open **Preview invoice** again and select **Share as PDF**.",
      ],
    },
    web: {
      open: { label: "Open Work log", path: "/app/invoicing" },
      steps: [
        "Open **Income**, then **Work log and invoicing** at the top. Log the work first if you have not done so.",
        "Select **Create invoice**, then tick the work under **Work to bill**.",
        "Check the **Client name** and **Issue date**. Add an address, VAT rate or payment notes if you need them.",
        "Select **Create draft invoice**. The invoice shows in the list of invoices as a draft.",
        "Check the draft. When it is right, select **Issue invoice**.",
        "Select **Print / Save as PDF**.",
      ],
    },
    questions: [
      {
        question: "How do I add my business name, address or VAT number?",
        answer:
          "Open the invoicing settings on the same page and fill in your details. Then select **Save invoicing settings**.",
      },
      {
        question: "Can I use my own invoice number?",
        answer:
          "Yes. Type it under **Invoice number (optional)** when you create the invoice. Leave it empty to use the next number.",
      },
      {
        question: "Is there a limit on invoices?",
        answer: "The free plan has a monthly limit on the invoices you issue. Plus has no limit.",
        feature: "plus",
      },
      {
        question: "How do I correct an invoice I have issued?",
        answer:
          "Use the restore button beside its status to make it a draft again. **Edit draft** changes the number, client name, VAT rate and notes.",
      },
    ],
    related: ["log-your-work", "record-an-invoice-payment"],
    parts: [
      "web/invoicing.invoices-panel",
      "web/invoicing.print-sheet",
      "web/invoicing.settings-panel",
      "mobile/mobile-invoicing.workspace",
    ],
    feature: "workLog",
  },
  {
    id: "record-an-invoice-payment",
    topic: "work",
    title: "Mark an invoice as paid",
    answer:
      "Record the date the money reached you. If you use Self Assessment, you can add the income there in the same step.",
    words: "payment received client paid me late outstanding owed money in tax",
    phone: {
      open: { label: "Open Work log", path: "/page/invoicing" },
      steps: [
        "Open **More**, then **Work log and invoicing**.",
        "Open the list of invoices and find the one that was paid. It needs to be issued first.",
        "Select **Mark as paid** and choose the **Paid date**.",
        "If you see **Add to Self Assessment**, choose whether to add the income there.",
        "Select **Mark as paid** to save it.",
      ],
    },
    web: {
      open: { label: "Open Work log", path: "/app/invoicing" },
      steps: [
        "Open **Income**, then **Work log and invoicing** at the top.",
        "Open the list of invoices and find the one that was paid. It needs to be issued first.",
        "Select **Mark as paid** and choose the **Paid date**.",
        "If you see **Add to Self Assessment**, choose whether to add the income there.",
        "Select **Mark as paid** to save it.",
      ],
    },
    questions: [
      {
        question: "What if I chose the wrong date?",
        answer:
          "Select **Change paid date** on the invoice. If it added income to Self Assessment, that moves to the new date too.",
      },
      {
        question: "What if it was not paid after all?",
        answer:
          "Select **Mark as not paid**. The invoice goes back to issued, and any income it added to Self Assessment is removed. If you have since changed that income or added a receipt, Flump asks you to sort that out first.",
      },
    ],
    related: ["create-an-invoice", "add-self-assessment-records"],
    parts: ["web/invoicing.invoices-panel", "mobile/mobile-invoicing.workspace"],
    feature: "workLog",
  },
] as const satisfies ReadonlyArray<HelpArticle>;
