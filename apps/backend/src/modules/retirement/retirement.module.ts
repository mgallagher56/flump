import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { RetirementPlan } from "../../entities/retirement-plan.entity";
import { RetirementController } from "./retirement.controller";
import { RetirementService } from "./retirement.service";

@Module({
  imports: [TypeOrmModule.forFeature([RetirementPlan])],
  controllers: [RetirementController],
  providers: [RetirementService],
  exports: [RetirementService],
})
export class RetirementModule {}
