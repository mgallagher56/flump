import { describe, expect, it } from "vite-plus/test";
import { newsEmail } from "./news-frame";

describe("newsEmail", () => {
  it("carries Resend's unsubscribe placeholder unescaped, in the words and in the page", () => {
    const { text, html } = newsEmail({
      subject: "Headline",
      blocks: [{ text: "Words." }],
      year: 2027,
    });
    expect(html).toContain('href="{{{RESEND_UNSUBSCRIBE_URL}}}"');
    expect(text).toContain("Stop these emails:\n{{{RESEND_UNSUBSCRIBE_URL}}}");
    expect(text).toContain("because you asked for news and offers from Flump");
  });
});
