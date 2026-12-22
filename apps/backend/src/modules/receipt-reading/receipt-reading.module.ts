import { Module } from "@nestjs/common";
import { FeaturesModule } from "../../features/features.module";
import { EnvReceiptReadSource, RECEIPT_READ_SOURCE } from "./receipt-read.client";
import { ReceiptReadController } from "./receipt-read.controller";
import { ReceiptReadService } from "./receipt-read.service";
import { RECEIPT_READ_STORAGE, ReceiptReadStore } from "./receipt-read.store";

/** Reading a receipt into an expense draft with AI: the routes, the model client and the log. */
@Module({
  imports: [FeaturesModule],
  controllers: [ReceiptReadController],
  providers: [
    ReceiptReadService,
    { provide: RECEIPT_READ_STORAGE, useClass: ReceiptReadStore },
    // The key is read per receipt, from where the switch reads it (config/receipt-reading.config.ts).
    { provide: RECEIPT_READ_SOURCE, useFactory: () => new EnvReceiptReadSource() },
  ],
})
export class ReceiptReadingModule {}
