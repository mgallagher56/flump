import { AI_DATA_SETS } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

/** The data set keys the CHECK below allows, as SQL. A new key needs a migration. */
const AI_DATA_SETS_SQL = `ARRAY[${AI_DATA_SETS.map((k) => `'${k}'`).join(", ")}]::text[]`;

/**
 * What one person lets AI read (owner, 20 Dec 2026): the data sets they have turned on and whether
 * personal details are shown. At most one row per person; no row reads as nothing shared and
 * details hidden. `version` counts saves for optimistic concurrency (PUT /ai-data-access).
 */
@Entity("ai_data_access")
@Index("UQ_ai_data_access_user_id", ["userId"], { unique: true })
@Check("CHK_ai_data_access_data_sets", `"data_sets" <@ ${AI_DATA_SETS_SQL}`)
@Check("CHK_ai_data_access_version", `"version" >= 1`)
export class AiDataAccess {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id" })
  userId: string;

  @Column({ name: "data_sets", type: "text", array: true, default: () => "'{}'" })
  dataSets: Array<AiDataSet>;

  @Column({ name: "show_personal_details", type: "boolean", default: false })
  showPersonalDetails: boolean;

  @Column({ type: "integer", default: 1 })
  version: number;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
