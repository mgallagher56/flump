import { randomInt } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import type { Repository } from "typeorm";
import { McpOAuthConnection } from "../../entities/mcp-oauth-connection.entity";
import { USER_IDENTITY_ADAPTER } from "../../identity/identity.adapter";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";
import { deleteUnusedSignInPeopleDaily } from "../privacy/ai-app-sign-in-people";
import { retryAiAppAuthorizations } from "../privacy/end-ai-app-authorizations";

/** The first run waits this long after boot, plus jitter, so instances do not all call at once. */
export const FIRST_RUN_DELAY_MS = 5 * 60 * 1000;
const FIRST_RUN_JITTER_MS = 5 * 60 * 1000;
const RUN_EVERY_MS = 24 * 60 * 60 * 1000;

/**
 * Once a day, asks WorkOS again to end the sign-ins of disconnected AI apps it did not confirm at
 * the time (`retryAiAppAuthorizations`). Safe to run on every instance: ending one twice does
 * nothing. A shutdown waits for the one call on its way and starts no more.
 */
@Injectable()
export class AiAppAuthorizationRetry implements OnApplicationBootstrap, OnModuleDestroy {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | undefined;
  private stopped = false;

  constructor(
    @InjectRepository(McpOAuthConnection)
    private readonly connections: Pick<Repository<McpOAuthConnection>, "find" | "query" | "update">,
    @Inject(USER_IDENTITY_ADAPTER)
    private readonly identity: Pick<
      UserIdentityAdapter,
      "endAppAuthorizations" | "finishesAiAppSignIns" | "deleteAiAppSignInPerson"
    >,
  ) {}

  onApplicationBootstrap(): void {
    this.schedule(FIRST_RUN_DELAY_MS + randomInt(FIRST_RUN_JITTER_MS));
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.running;
  }

  private schedule(delayMs: number): void {
    if (this.stopped) {
      return;
    }
    this.timer = setTimeout(() => {
      this.running = this.run().finally(() => this.schedule(RUN_EVERY_MS));
    }, delayMs);
    // Never keeps the process alive on its own.
    this.timer.unref?.();
  }

  private async run(): Promise<void> {
    const { connections, identity } = this;
    const stopped = () => this.stopped;
    await retryAiAppAuthorizations({ connections, identity }, stopped);
    await deleteUnusedSignInPeopleDaily({ db: connections, identity }, stopped);
  }
}
