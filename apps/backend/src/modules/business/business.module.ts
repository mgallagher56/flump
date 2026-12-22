import { Module } from "@nestjs/common";
import { BusinessController } from "./business.controller";
import { BusinessService } from "./business.service";

/** The Business area. Erasure, reset and export of its rows live in the privacy module. */
@Module({ controllers: [BusinessController], providers: [BusinessService] })
export class BusinessModule {}
