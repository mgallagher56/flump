import { describe, expect, it, vi } from "vite-plus/test";
import { resolveMailConfig } from "./mail.config";
import { mailerFromEnv } from "./mail.module";
import { DisabledMailer, MailError } from "./mailer";
import { ResendMailer } from "./resend.mailer";

const key = () => ["re", "test", String(Date.now())].join("_");

describe("resolveMailConfig", () => {
  it("is on with both variables, trimmed", () => {
    const apiKey = key();
    expect(
      resolveMailConfig({ RESEND_API_KEY: ` ${apiKey} `, MAIL_FROM: " Flump <hello@flump.io> " }),
    ).toEqual({ config: { apiKey, from: "Flump <hello@flump.io>" }, problem: null });
    expect(
      resolveMailConfig({ RESEND_API_KEY: apiKey, MAIL_FROM: "hello@flump.io" }).config,
    ).toEqual({ apiKey, from: "hello@flump.io" });
  });

  it("is off, with no problem, when neither is set or both are blank", () => {
    expect(resolveMailConfig({})).toEqual({ config: null, problem: null });
    expect(resolveMailConfig({ RESEND_API_KEY: " ", MAIL_FROM: "" })).toEqual({
      config: null,
      problem: null,
    });
  });

  it("is off and names the variable when only one is set", () => {
    expect(resolveMailConfig({ RESEND_API_KEY: key() }).problem).toContain("MAIL_FROM is unset");
    expect(resolveMailConfig({ MAIL_FROM: "hello@flump.io" }).problem).toContain(
      "RESEND_API_KEY is unset",
    );
  });

  it("is off for a MAIL_FROM that is not one sender, without echoing the value", () => {
    for (const from of [
      "Flump",
      "a@b.io, c@d.io",
      "Flump <hello@flump.io>\r\nBcc: x@y.io",
      "<hello@flump.io>",
    ]) {
      const result = resolveMailConfig({ RESEND_API_KEY: key(), MAIL_FROM: from });
      expect(result.config, from).toBeNull();
      expect(result.problem).toBe("MAIL_FROM is not one sender like Flump <hello@flump.io>");
    }
  });
});

describe("mailerFromEnv", () => {
  it("gives a Resend mailer when configured and a disabled one otherwise, warning only on a problem", async () => {
    const warn = vi.fn();
    const on = mailerFromEnv({ RESEND_API_KEY: key(), MAIL_FROM: "hello@flump.io" }, { warn });
    expect(on).toBeInstanceOf(ResendMailer);
    expect(on.configured).toBe(true);

    const off = mailerFromEnv({}, { warn });
    expect(off).toBeInstanceOf(DisabledMailer);
    expect(off.configured).toBe(false);
    expect(warn).not.toHaveBeenCalled();

    const secret = key();
    mailerFromEnv({ RESEND_API_KEY: secret }, { warn });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).not.toContain(secret);

    await expect(
      off.send({ to: "", subject: "", text: "", html: "", idempotencyKey: "k" }),
    ).rejects.toEqual(new MailError("not_configured"));
  });
});
