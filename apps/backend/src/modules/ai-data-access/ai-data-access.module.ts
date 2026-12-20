import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AiDataAccess } from "../../entities/ai-data-access.entity";
import { AiDataAccessController } from "./ai-data-access.controller";
import { AiDataAccessService } from "./ai-data-access.service";

/**
 * What each person lets AI read. A leaf module: Connect AI (AgentModule) and in-app AI answers
 * (AskModule) import it to gate on it.
 */
@Module({
  imports: [TypeOrmModule.forFeature([AiDataAccess])],
  controllers: [AiDataAccessController],
  providers: [AiDataAccessService],
  exports: [AiDataAccessService],
})
export class AiDataAccessModule {}
