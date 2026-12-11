import { Module } from "@nestjs/common";
import { ReceiptCleanup } from "./receipt-cleanup";
import { createReceiptObjectStore, RECEIPT_OBJECT_STORE } from "./receipt-object-store";

/**
 * Receipt files in object storage: the store (a bucket, or a local directory outside production)
 * and the clean-up that deletes queued objects. The tax module (the receipt routes) and the privacy
 * module (export and erasure) import it; Nest makes one instance, so both use the one store and
 * one clean-up schedule.
 */
@Module({
  providers: [
    { provide: RECEIPT_OBJECT_STORE, useFactory: () => createReceiptObjectStore(process.env) },
    ReceiptCleanup,
  ],
  exports: [RECEIPT_OBJECT_STORE, ReceiptCleanup],
})
export class ReceiptsModule {}
