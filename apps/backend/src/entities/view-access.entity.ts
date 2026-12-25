import { VIEW_ACCESS_KINDS, VIEW_ACCESS_PART_KEYS } from "@flump/api-contract";
import type { ViewAccessKind, ViewAccessPartKey } from "@flump/api-contract";
import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

const sqlList = (values: ReadonlyArray<string>) => values.map((value) => `'${value}'`).join(", ");

/**
 * View-only access (AddViewAccess1798810000000; docs/legal/dpia-view-only-access.md): what one person
 * lets one other person look at, and until when. Three states, held by the checks below:
 * - waiting: `link_expires_at` is set and nobody has opened the link.
 * - open: `viewer_user_id` is the account that opened it.
 * - ended: `ended_on` is set (stopped, left, or an account deleted), or `ends_on` has passed.
 *
 * It holds the day somebody looked and never the time, so `updated_at` moves only when the giver
 * changes the choice, and is set by hand: an automatic one would record the moment of each look.
 */
@Entity("view_accesses")
@Index("UQ_view_accesses_token_hash", ["tokenHash"], { unique: true })
@Index("IDX_view_accesses_giver", ["giverUserId"])
@Index("IDX_view_accesses_viewer", ["viewerUserId"])
@Check("CHK_view_accesses_kind", `"kind" IN (${sqlList(VIEW_ACCESS_KINDS)})`)
@Check("CHK_view_accesses_parts", `"parts" <@ ARRAY[${sqlList(VIEW_ACCESS_PART_KEYS)}]::text[]`)
@Check("CHK_view_accesses_choice", `cardinality("parts") + cardinality("tax_years") > 0`)
@Check("CHK_view_accesses_two_people", `"viewer_user_id" <> "giver_user_id"`)
@Check(
  "CHK_view_accesses_waiting",
  `"link_expires_at" IS NULL OR ("viewer_user_id" IS NULL AND "ended_on" IS NULL AND "first_looked_on" IS NULL AND "token_hash" IS NOT NULL AND "email" IS NOT NULL)`,
)
@Check(
  "CHK_view_accesses_opened",
  `"link_expires_at" IS NOT NULL OR "viewer_user_id" IS NOT NULL OR "ended_on" IS NOT NULL`,
)
@Check(
  "CHK_view_accesses_looked",
  `("first_looked_on" IS NULL) = ("last_looked_on" IS NULL) AND "first_looked_on" <= "last_looked_on"`,
)
export class ViewAccess {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "giver_user_id", type: "varchar" })
  giverUserId: string;

  /** The account that opened the link; null while it waits and once that account is deleted. */
  @Column({ name: "viewer_user_id", type: "varchar", nullable: true })
  viewerUserId: string | null;

  /** The address the giver typed, trimmed and in lower case. Encrypted when stored (NAME_COLUMNS). */
  @Column({ type: "text", nullable: true })
  email: string | null;

  @Column({ type: "varchar", length: 16 })
  kind: ViewAccessKind;

  @Column({ type: "text", array: true })
  parts: Array<ViewAccessPartKey>;

  @Column({ name: "tax_years", type: "text", array: true })
  taxYears: Array<string>;

  /** The last UK calendar date the viewer can look. */
  @Column({ name: "ends_on", type: "date" })
  endsOn: string;

  /** SHA-256 of the link's token. The token is shown once, to the giver, and never stored. */
  @Column({ name: "token_hash", type: "varchar", length: 64, nullable: true })
  tokenHash: string | null;

  /** When the unopened link stops working; null from the moment it is opened. */
  @Column({ name: "link_expires_at", type: "timestamptz", nullable: true })
  linkExpiresAt: Date | null;

  @Column({ name: "first_looked_on", type: "date", nullable: true })
  firstLookedOn: string | null;

  @Column({ name: "last_looked_on", type: "date", nullable: true })
  lastLookedOn: string | null;

  /** The UK date it was ended early. Access that ran out has none: it ended on `ends_on`. */
  @Column({ name: "ended_on", type: "date", nullable: true })
  endedOn: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @Column({ name: "updated_at", type: "timestamptz", default: () => "now()" })
  updatedAt: Date;
}
