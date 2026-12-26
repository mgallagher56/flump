import type { AdvertReportResponse, AdvertResponse, SaveAdvertRequest } from "@flump/api-contract";
import { advertNamed } from "@flump/business-details/adverts";
import { Inject, Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";

const AdvertRow = z.object({ advert: z.string() });
const ReportRow = z.object({
  advert: z.string(),
  accounts: z.number(),
  setUps: z.number(),
  paying: z.number(),
});

/** The advert that brought each person to their account, and what each advert brought. */
@Injectable()
export class AdvertsService {
  constructor(
    @Inject(DataSource) private readonly dataSource: Pick<DataSource, "transaction" | "query">,
  ) {}

  async get(userId: string): Promise<AdvertResponse> {
    const [row] = parseRows(
      "adverts.get",
      AdvertRow,
      await this.dataSource.query(`SELECT "advert" FROM "sign_up_adverts" WHERE "user_id" = $1`, [
        userId,
      ]),
    );
    return { advert: row?.advert ?? null };
  }

  /**
   * Saves nothing for an account that has agreed to the terms more than once: an older one that is
   * asked again. The web app calls this only right after an agreement, so exactly one means new.
   */
  async save(userId: string, { advert, accepted }: SaveAdvertRequest): Promise<AdvertResponse> {
    const name = advertNamed(advert);
    if (name !== null) {
      await this.dataSource.transaction((manager) =>
        manager.query(
          `INSERT INTO "sign_up_adverts" ("user_id", "advert", "accepted")
           SELECT $1::varchar, $2::varchar, $3::boolean
           WHERE (SELECT count(*) FROM "terms_acceptances" WHERE "user_id" = $1::varchar) = 1
           ON CONFLICT ("user_id") DO NOTHING`,
          [userId, name, accepted],
        ),
      );
    }
    return this.get(userId);
  }

  async remove(userId: string): Promise<AdvertResponse> {
    await this.dataSource.transaction((manager) =>
      manager.query(`DELETE FROM "sign_up_adverts" WHERE "user_id" = $1`, [userId]),
    );
    return { advert: null };
  }

  /** Paying: a paid plan of their own that has not run out. One given by hand is not a sale. */
  async report(): Promise<AdvertReportResponse> {
    const adverts = parseRows(
      "adverts.report",
      ReportRow,
      await this.dataSource.query(
        `SELECT a."advert",
                count(*)::int AS "accounts",
                (count(*) FILTER (WHERE p."onboarding_completed"))::int AS "setUps",
                (count(*) FILTER (WHERE EXISTS (
                  SELECT 1 FROM "entitlement_grants" g
                  WHERE g."user_id" = a."user_id" AND g."source" <> 'manual'
                    AND g."status" = 'active' AND g."current_period_end" > now()
                )))::int AS "paying"
         FROM "sign_up_adverts" a
         LEFT JOIN "user_profiles" p ON p."user_id" = a."user_id"
         GROUP BY a."advert"
         ORDER BY count(*) DESC, a."advert"`,
      ),
    );
    return { adverts };
  }
}
