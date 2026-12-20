import type { AskPackSources } from "@flump/finance-engine";
import { Injectable } from "@nestjs/common";
import { FinancialPictureService } from "../agent/financial-picture.service";

/** Reads the saved data a figure pack is built from. An interface so unit tests pass their own. */
export interface AskSourcesReader {
  read(userId: string, now: Date): Promise<AskPackSources>;
}

export const ASK_SOURCES = Symbol("ASK_SOURCES");

/**
 * The figure pack's sources from the one server-side picture assembler (FinancialPictureService),
 * never from anything the app sends. Both ideas questions read the budget figures in the picture.
 */
@Injectable()
export class PictureAskSources implements AskSourcesReader {
  constructor(private readonly pictures: FinancialPictureService) {}

  async read(userId: string, now: Date): Promise<AskPackSources> {
    const loaded = await this.pictures.load(userId, { asOf: now });
    return { picture: loaded.picture };
  }
}
