import { Module } from "@nestjs/common";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { FeaturesModule } from "../../features/features.module";
import { AgentModule } from "../agent/agent.module";
import { AiDataAccessModule } from "../ai-data-access/ai-data-access.module";
import { ASK_MODEL_SOURCE, EnvAskModelSource } from "./ask-model.client";
import { ASK_SOURCES, PictureAskSources } from "./ask-sources";
import { AskController } from "./ask.controller";
import { AskService } from "./ask.service";
import { ASK_STORAGE, AskStore } from "./ask.store";

/** In-app AI questions: the routes, the model client, the figure sources and the usage log. */
@Module({
  // AgentModule: the one server-side financial picture assembler.
  // AiDataAccessModule: answers need a data set shared, and each question its own set.
  imports: [AgentModule, AiDataAccessModule, BillingCoreModule, FeaturesModule],
  controllers: [AskController],
  providers: [
    AskService,
    { provide: ASK_STORAGE, useClass: AskStore },
    { provide: ASK_SOURCES, useClass: PictureAskSources },
    // The key is read per question, from where the `ask` switch reads it (config/ask.config.ts).
    { provide: ASK_MODEL_SOURCE, useFactory: () => new EnvAskModelSource() },
  ],
})
export class AskModule {}
