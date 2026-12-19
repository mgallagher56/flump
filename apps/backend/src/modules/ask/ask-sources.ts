import { getUkCalendarDate, selectSavedNetWorthSeries } from "@flump/finance-engine";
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
 * never from anything the app sends: the picture, the saved accounts, the saved net worth series to
 * this month (as the history page and the MCP context pack read it) and each account's stored type.
 */
@Injectable()
export class PictureAskSources implements AskSourcesReader {
  constructor(private readonly pictures: FinancialPictureService) {}

  async read(userId: string, now: Date): Promise<AskPackSources> {
    const loaded = await this.pictures.load(userId, { asOf: now });
    const { accounts, details, netWorthBasis } = loaded.input;
    return {
      picture: loaded.picture,
      accounts,
      netWorthSeries: selectSavedNetWorthSeries(
        accounts,
        details,
        getUkCalendarDate(now).slice(0, 7),
        netWorthBasis,
      ),
      // The series keys accounts by their id in lower case.
      accountTypes: new Map(
        accounts
          .filter((a) => a.id)
          .map((a) => [String(a.id).toLowerCase(), String(a.type ?? "other")]),
      ),
    };
  }
}
