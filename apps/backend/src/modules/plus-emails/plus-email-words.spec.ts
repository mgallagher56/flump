import { describe, expect, it } from "vite-plus/test";
import { cancelledEmail, reminderEmail, renewedEmail } from "./plus-email-words";

const BASE = { webOrigin: "https://app.example.invalid", people: 1 } as const;
const words = (email: { text: string }) => email.text.split("\n\n--\n")[0];

describe("the reminder before a renewal", () => {
  const monthly = {
    ...BASE,
    plan: "monthly",
    today: "2027-07-01",
    renewsOn: "2027-07-15",
    thenOn: "2027-08-15",
    amountDue: 499,
    laterPrice: 499,
    previous: { amount: 499, paidOn: "2027-06-15" },
  } as const;

  it("says the date, the amount, how to stop it, the last payment and what follows", () => {
    const email = reminderEmail(monthly);
    expect(email.subject).toBe("Reminder: your Flump Plus renews on 15 July 2027");
    expect(words(email)).toBe(
      [
        "Your monthly Flump Plus plan renews on 15 July 2027. You will pay £4.99 that day, unless you cancel first.",
        "To stop this payment: cancel by the end of 14 July 2027. In Settings, open Your plan and choose Manage subscription. Flump Plus then stays on until 15 July 2027, and you pay nothing more.",
        "Open Your plan: https://app.example.invalid/app/settings?tab=plan",
        "Your last renewal payment: £4.99 on 15 June 2027.",
        "If you do not cancel: after 15 July 2027 you pay £4.99 every month until you cancel. The next of those payments is due on 15 August 2027. The least you will pay from 15 July 2027 is £4.99.",
        "If you cannot cancel in Settings, or you need help, email support@flump.io.",
      ].join("\n\n"),
    );
  });

  it("says how much more a payment is than the last one", () => {
    const text = words(reminderEmail({ ...monthly, people: 2, amountDue: 749, laterPrice: 749 }));
    expect(text).toContain("Your monthly Flump Plus plan for two renews");
    expect(text).toContain("That is £2.50 more than your last renewal payment.");
  });

  it("says it of the later payments when only they are more", () => {
    const text = words(reminderEmail({ ...monthly, amountDue: 100, laterPrice: 749 }));
    expect(text).toContain("You will pay £1 that day, unless you cancel first.\n");
    expect(text).toContain(
      "you pay £7.49 every month until you cancel. That is £2.50 more than your last renewal payment.",
    );
  });

  it("leaves out a last renewal payment when there has been none", () => {
    const text = words(
      reminderEmail({
        ...monthly,
        plan: "annual",
        renewsOn: "2028-01-05",
        thenOn: "2029-01-05",
        amountDue: 4499,
        laterPrice: 4499,
        previous: null,
      }),
    );
    expect(text).not.toContain("last renewal payment");
    expect(text).toContain("you pay £44.99 every year until you cancel.");
  });
});

describe("the notice that a yearly plan renewed", () => {
  const renewed = { ...BASE, plan: "annual", renewedOn: "2028-01-05" } as const;

  it("says the plan goes on, the 14 days, the full refund and what follows", () => {
    const email = renewedEmail({ ...renewed, today: "2028-01-05" });
    expect(email.subject).toBe("Your Flump Plus has renewed: you can cancel until 19 January 2028");
    expect(words(email)).toBe(
      [
        "Your annual Flump Plus plan renewed on 5 January 2028 and carries on for another year.",
        "You can change your mind: you have a right to cancel this renewal from 5 January 2028 to the end of 19 January 2028. You do not have to give a reason. If you cancel, we refund the full amount you paid for the new year, and Flump Plus ends.",
        "To cancel and get the refund: use Send feedback in the menu, or email support@flump.io.",
        "After 19 January 2028: the right to this refund ends. You can still cancel at any time in Settings, under Manage subscription. Flump Plus then stays on until the end of the year you have paid for.",
      ].join("\n\n"),
    );
  });

  it("counts the 14 days from a notice that goes late", () => {
    expect(renewedEmail({ ...renewed, today: "2028-01-08" }).subject).toContain("22 January 2028");
  });
});

describe("the notice that a plan was cancelled", () => {
  const cancelled = { ...BASE, plan: "monthly", endsOn: "2027-03-15" } as const;

  it("says when it ends and that Plus stays on until then", () => {
    const email = cancelledEmail({ ...cancelled, today: "2027-03-01" });
    expect(email.subject).toBe("You have cancelled Flump Plus");
    expect(words(email)).toBe(
      [
        "You have cancelled your monthly Flump Plus plan. It ends on 15 March 2027, and you will not pay for it again.",
        "Flump Plus stays on until then. You keep your account and what you have saved, on the free plan.",
        "If you did not cancel, or you have a question about a refund, email support@flump.io.",
      ].join("\n\n"),
    );
  });

  it("says when it ended for a plan that stopped at once", () => {
    const text = words(cancelledEmail({ ...cancelled, today: "2027-03-15" }));
    expect(text).toContain("It ended on 15 March 2027");
    expect(text).not.toContain("stays on until then");
  });
});
