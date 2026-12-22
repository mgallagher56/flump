import { readFileSync } from "node:fs";
import { join } from "node:path";
import { contrast } from "@flump/tokens/contrast";
import { dark, light } from "@flump/tokens/native";
import { describe, expect, it } from "vite-plus/test";
import { EMAIL_LOGO_URL, optionalEmail, serviceEmail } from "./email-layout";
import type { EmailContent } from "./email-layout";
import { welcomeEmail } from "./welcome-email";

const content: EmailContent = {
  subject: "A subject",
  heading: "A heading",
  blocks: [
    { text: "First words." },
    { button: { label: "Do it", href: "https://a.invalid/do?x=1&y=2" } },
    { lead: "Changed:", text: "This <b>part</b>." },
    { text: "Go to", link: { label: "Settings", href: "https://a.invalid/settings" } },
    { text: "Write to", mailto: "help@a.invalid" },
  ],
  year: 2027,
};
const optOut = {
  why: "You asked for this.",
  stop: { label: "Stop these emails", href: "https://a.invalid/stop?token=t" },
};
const FOOTER =
  "--\n© 2027 Flump Tech Ltd. Registered in England and Wales, company number 17648881. Registered office: 124 City Road, London, EC1V 2NX.\nPrivacy notice: https://flump.io/privacy\nSupport: support@flump.io\n";

describe("serviceEmail", () => {
  it("writes the plain text in order, with links written out and the company footer", () => {
    expect(serviceEmail(content).text).toBe(
      [
        "A heading",
        "First words.",
        "Do it: https://a.invalid/do?x=1&y=2",
        "Changed: This <b>part</b>.",
        "Go to Settings: https://a.invalid/settings",
        "Write to help@a.invalid.",
        FOOTER,
      ].join("\n\n"),
    );
  });

  it("uses the subject as the heading when there is none, and does not repeat it in the text", () => {
    const email = serviceEmail({ ...content, heading: undefined });
    expect(email.html).toMatch(/<h1[^>]*>A subject<\/h1>/);
    expect(email.text.startsWith("First words.")).toBe(true);
  });

  it("escapes words and addresses in the HTML", () => {
    const { html } = serviceEmail(content);
    expect(html).toContain("<strong>Changed:</strong> This &lt;b&gt;part&lt;/b&gt;.");
    expect(html).toContain('href="https://a.invalid/do?x=1&amp;y=2"');
  });

  it("carries the company line, the privacy notice link and no way to unsubscribe", () => {
    const email = serviceEmail(content);
    expect(email.html).toContain("company number 17648881");
    expect(email.html).toContain('href="https://flump.io/privacy"');
    expect(email).not.toHaveProperty("headers");
    expect(email.html).not.toContain("Stop these emails");
  });

  it("loads one image, the same for everyone, and nothing else from outside", () => {
    const { html } = serviceEmail(content);
    expect([...html.matchAll(/src="([^"]+)"/g)].map((match) => match[1])).toEqual([EMAIL_LOGO_URL]);
    expect(html).not.toMatch(/<script|<link|@import|url\(/);
  });
});

describe("Outlook on Windows", () => {
  it("gets the 560 px width and the button's padding from tables, which it reads", () => {
    const { html } = serviceEmail(content);
    expect(html).toContain('<!--[if mso]><table role="presentation" width="560"');
    expect(html).toContain("<!--[if mso]></td></tr></table><![endif]-->");
    expect(html).toMatch(/<td class="button"[^>]*padding: 14px 24px;[^>]*><a class="button"/);
  });
});

describe("optionalEmail", () => {
  it("says why it came and how to stop it, in both bodies and in the one-click headers", () => {
    const email = optionalEmail(content, optOut);
    expect(email.text).toContain(
      "You asked for this. Stop these emails:\nhttps://a.invalid/stop?token=t\n\n--",
    );
    expect(email.html).toMatch(
      /You asked for this\. <a class="link" href="https:\/\/a\.invalid\/stop\?token=t"[^>]*>Stop these emails<\/a>\./,
    );
    expect(email.headers).toEqual({
      "List-Unsubscribe": "<https://a.invalid/stop?token=t>",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  });
});

describe("the look", () => {
  it.each([
    ["light", light.colors],
    ["dark", dark.colors],
  ] as const)("reads at 4.5:1 or better in %s", (_theme, colors) => {
    for (const [text, ground] of [
      [colors["text.primary"], colors["surface.card"]],
      [colors["text.primary"], colors["surface.canvas"]],
      [colors["text.muted"], colors["surface.canvas"]],
      [colors.primary, colors["surface.card"]],
      [colors.primary, colors["surface.canvas"]],
      [colors["primary.foreground"], colors["primary.solid"]],
    ] as const) {
      expect(contrast(text, ground, ground), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("has its logo on the marketing site, at the address the email names", () => {
    const file = readFileSync(
      join(__dirname, "../../../marketing/public", new URL(EMAIL_LOGO_URL).pathname),
    );
    // A PNG's first eight bytes, then its width: 120 px, three times the 40 px it shows at.
    expect(file.subarray(1, 4).toString("latin1")).toBe("PNG");
    expect(file.readUInt32BE(16)).toBe(120);
  });
});

describe("welcomeEmail", () => {
  it("has the signed words and no promotion", () => {
    const email = welcomeEmail(2027);
    expect(email.subject).toBe("Your Flump account is ready");
    expect(email.text).toBe(
      [
        "Welcome to Flump",
        "Your Flump account is set up with this email address.",
        "Open Flump: https://app.flump.io/app",
        "You can download a copy of your data or delete your account at any time, in Settings.",
        "If you did not make this account, or you need help, email support@flump.io.",
        "We send this email once, to every new account.",
        FOOTER,
      ].join("\n\n"),
    );
    expect(email.text).not.toMatch(/plus|offer|feature|£/i);
  });
});
