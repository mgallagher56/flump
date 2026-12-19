import { Module } from "@nestjs/common";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { anthropicApiKey } from "../../config/ask.config";
import { FeaturesModule } from "../../features/features.module";
import { AgentModule } from "../agent/agent.module";
import { AnthropicAskModelClient, ASK_MODEL_CLIENT } from "./ask-model.client";
import type { AskModelClient } from "./ask-model.client";
import { ASK_SOURCES, PictureAskSources } from "./ask-sources";
import { AskController } from "./ask.controller";
import { AskService } from "./ask.service";
import { ASK_STORAGE, AskStore } from "./ask.store";

/** In-app AI questions: the routes, the model client, the figure sources and the usage log. */
@Module({
  // AgentModule: the one server-side financial picture assembler.
  imports: [AgentModule, BillingCoreModule, FeaturesModule],
  controllers: [AskController],
  providers: [
    AskService,
    { provide: ASK_STORAGE, useClass: AskStore },
    { provide: ASK_SOURCES, useClass: PictureAskSources },
    {
      provide: ASK_MODEL_CLIENT,
      // Null without a key: the `ask` area then reports itself off (config/ask.config.ts).
      useFactory: (): AskModelClient | null => {
        const key = anthropicApiKey(process.env);
        return key === null ? null : new AnthropicAskModelClient(key);
      },
    },
  ],
})
export class AskModule {}
