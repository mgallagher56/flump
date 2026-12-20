import { describe, expect, it } from "vite-plus/test";
import { checkInReminderEmail, longMonth, unsubscribeUrl } from "./check-in-reminder-email";

// Built at runtime: a sample secret, never a literal.
const token = ["tok", "abc", "_-9"].join("");
const input = {
  month: "2026-12",
  webOrigin: "https://app.example.invalid",
  unsubscribeToken: token,
};

describe("checkInReminderEmail", () => {
  it("writes the reminder: subject, body with the month, the check-in link, the stop link, the footer", () => {
    const email = checkInReminderEmail(input);

    expect(email.subject).toBe("Your monthly check-in");
    expect(email.text).toBe(
      [
        "Your monthly check-in is ready. When you have a few minutes, open Flump to update your balances for December 2026.",
        "Open your check-in: https://app.example.invalid/app/accounts/history?checkIn=1",
        `You get this email because you turned on check-in reminders. Stop these emails:\nhttps://app.example.invalid/email/unsubscribe?token=${token}\nYou can also turn them off in Settings.`,
        "--\n© 2026 Flump Finance Ltd. Company number 00000000. Registered office address to be confirmed.\n",
      ].join("\n\n"),
    );
    expect(email.html).toContain(
      '<a href="https://app.example.invalid/app/accounts/history?checkIn=1">Open your check-in</a>',
    );
    expect(email.html).toContain(
      `<a href="https://app.example.invalid/email/unsubscribe?token=${token}">Stop these emails</a>`,
    );
    expect(email.html).toContain('<html lang="en-GB">');
  });

  it("puts the unsubscribe URL alone on its own line in the plain text", () => {
    const lines = checkInReminderEmail(input).text.split("\n");
    expect(lines).toContain(`https://app.example.invalid/email/unsubscribe?token=${token}`);
  });

  it("sets the RFC 8058 one-click headers to the same unsubscribe URL", () => {
    expect(checkInReminderEmail(input).headers).toEqual({
      "List-Unsubscribe": `<https://app.example.invalid/email/unsubscribe?token=${token}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  });

  it("carries no figures and no judging words", () => {
    const { text } = checkInReminderEmail(input);
    // Links aside, the only digits are the year (body and footer) and the company number.
    const words = text.replaceAll(/https?:\/\/\S+/g, "").replaceAll(/2026|00000000/g, "");
    expect(words).not.toMatch(/\d|£/);
    expect(text.toLowerCase()).not.toMatch(/overdue|behind|streak|missed|!/);
  });

  it("escapes the link in the HTML and encodes the token in the URL", () => {
    expect(unsubscribeUrl("https://a.invalid", "a+b/c=")).toBe(
      "https://a.invalid/email/unsubscribe?token=a%2Bb%2Fc%3D",
    );
    const html = checkInReminderEmail({ ...input, webOrigin: 'https://a.invalid/"x' }).html;
    expect(html).toContain("https://a.invalid/&quot;x/app/accounts/history?checkIn=1");
    expect(html).not.toContain('"x/app');
  });
});

describe("longMonth", () => {
  it.each([
    ["2026-12", "December 2026"],
    ["2027-01", "January 2027"],
  ])("%s reads %s", (month, words) => {
    expect(longMonth(month)).toBe(words);
  });
});
