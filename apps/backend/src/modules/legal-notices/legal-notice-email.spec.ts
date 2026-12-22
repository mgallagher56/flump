import { describe, expect, it } from "vite-plus/test";
import { legalNoticeEmail, longUkDate } from "./legal-notice-email";

const terms = {
  version: "0.3",
  updated: "20 December 2026",
  effectiveFrom: "2027-01-03",
  summary: "Adds Flump Plus, the paid plan.",
};

describe("legalNoticeEmail", () => {
  it("writes the terms notice before the change applies: subject, version, date, change, link, way out, support, footer", () => {
    const email = legalNoticeEmail("terms", terms, new Date("2026-12-20T10:00:00Z"));

    expect(email.subject).toBe("Changes to Flump's terms");
    expect(email.text).toBe(
      [
        "Hello,",
        "We have updated Flump's terms of use. Version 0.3 applies from 3 January 2027.",
        "What has changed: Adds Flump Plus, the paid plan.",
        "Read the new terms of use: https://flump.io/terms",
        "If you do not agree to the new terms, you can delete your account before then. Go to Settings, then Data: https://app.flump.io/app/settings?tab=data",
        "Questions? Email us at support@flump.io.",
        "--\n© 2026 Flump Tech Ltd. Registered in England and Wales, company number 17648881. Registered office: 124 City Road, London, EC1V 2NX.\nPrivacy notice: https://flump.io/privacy\nSupport: support@flump.io\n",
      ].join("\n\n"),
    );
    expect(email.html).toMatch(
      /<a class="link" href="https:\/\/flump\.io\/terms"[^>]*>Read the new terms of use<\/a>/,
    );
    expect(email.html).toContain(
      "<strong>What has changed:</strong> Adds Flump Plus, the paid plan.",
    );
    expect(email.html).toMatch(/Questions\? Email us at <a [^>]*href="mailto:support@flump\.io"/);
    // A service message: no way to unsubscribe from it is offered.
    expect(`${email.html}${email.text}`.toLowerCase()).not.toMatch(/unsubscribe|stop these/);
    expect(email.html).toContain('<html lang="en-GB">');
  });

  it("says 'has applied since' and 'at any time' once the date has passed (UK date, not UTC)", () => {
    // 23:30 UTC on 2 January is 23:30 in London (GMT): still the day before.
    const before = legalNoticeEmail("terms", terms, new Date("2027-01-02T23:30:00Z"));
    expect(before.text).toContain("applies from 3 January 2027");
    // On the day itself the version applies already.
    const onTheDay = legalNoticeEmail("terms", terms, new Date("2027-01-03T00:30:00Z"));
    expect(onTheDay.text).toContain("Version 0.3 has applied since 3 January 2027.");
    expect(onTheDay.text).toContain("you can delete your account at any time.");
    expect(onTheDay.text).toContain("© 2027 Flump Tech Ltd.");
  });

  it("writes the privacy notice with its own subject, name and link", () => {
    const email = legalNoticeEmail(
      "privacy",
      {
        version: "0.9",
        updated: "20 December 2026",
        effectiveFrom: "2026-12-20",
        summary: "Adds email.",
      },
      new Date("2026-12-19T12:00:00Z"),
    );
    expect(email.subject).toBe("Changes to Flump's privacy notice");
    expect(email.text).toContain("Read the new privacy notice: https://flump.io/privacy");
    expect(email.text).toContain(
      "If you are not happy with the change, you can delete your account before then.",
    );
  });

  it("escapes the summary and version in the HTML", () => {
    const email = legalNoticeEmail(
      "terms",
      { ...terms, summary: `Fees <b>&</b> "plans"` },
      new Date("2026-12-20T10:00:00Z"),
    );
    expect(email.html).toContain("Fees &lt;b&gt;&amp;&lt;/b&gt; &quot;plans&quot;");
    expect(email.text).toContain(`Fees <b>&</b> "plans"`);
  });

  it("uses no em dashes or exclamation marks", () => {
    const email = legalNoticeEmail("terms", terms, new Date("2026-12-20T10:00:00Z"));
    // The words a person reads: the text between the body's tags. The style block and the tags
    // themselves hold marks of their own.
    const body = email.html.slice(email.html.indexOf("<body"));
    const words = Array.from(body.matchAll(/>([^<>]+)</g), ([, text]) => text).join("");
    expect(words).toContain("What has changed:");
    expect(`${email.subject}${email.text}${words}`).not.toMatch(/[\u2014!]/);
  });
});

describe("longUkDate", () => {
  it("writes a UK day in words", () => {
    expect(longUkDate("2026-12-25")).toBe("25 December 2026");
    expect(longUkDate("2027-06-01")).toBe("1 June 2027");
  });
});
