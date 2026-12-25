import { Inject, Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { BankConnection } from "../../entities/bank-connection.entity";
import type { BeforeErasure } from "../../user-data/user-data";
import { BANK_CONSENT_REVOKER } from "./bank-consent-revoker";
import type { BankConsentRevoker } from "./bank-consent-revoker";

/** Revokes consent at each bank before an erasure deletes the connections (BE-04, H10). */
@Injectable()
export class BankConsentBeforeErasure implements BeforeErasure {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(BANK_CONSENT_REVOKER) private readonly revoker: BankConsentRevoker,
  ) {}

  async run(userId: string): Promise<void> {
    const connections = await this.dataSource.getRepository(BankConnection).find({
      where: { userId },
      select: { id: true, institutionId: true, authType: true },
    });
    await this.revoker.revokeAll(userId, connections);
  }
}
