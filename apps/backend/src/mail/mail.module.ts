import { Logger, Module } from "@nestjs/common";
import { resolveMailConfig } from "./mail.config";
import { DisabledMailer, MAILER } from "./mailer";
import type { Mailer } from "./mailer";
import { ResendMailer } from "./resend.mailer";

/** The mailer for this process: Resend when configured, otherwise one that is off. */
export function mailerFromEnv(
  env: Record<string, string | undefined>,
  logger: Pick<Logger, "warn"> = new Logger("MailModule"),
): Mailer {
  const { config, problem } = resolveMailConfig(env);
  if (problem) {
    logger.warn(`Email is off: ${problem}`);
  }
  return config ? new ResendMailer(config) : new DisabledMailer();
}

@Module({
  providers: [{ provide: MAILER, useFactory: () => mailerFromEnv(process.env) }],
  exports: [MAILER],
})
export class MailModule {}
