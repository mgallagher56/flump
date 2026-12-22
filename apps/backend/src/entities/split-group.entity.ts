import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

/**
 * A group sharing costs (AddSplitCosts1798430000000; owner, 22 Dec 2026). Belongs to nobody in
 * particular: who is in it is `split_people`, and the group goes when the last person with a Flump
 * account leaves or deletes their account (modules/privacy/split-costs-leave.ts). Every write in a
 * group locks this row first, so two changes at once happen one after the other.
 */
@Entity("split_groups")
export class SplitGroup {
  /** Made by the app, so sending a new group twice never makes two. */
  @PrimaryColumn("uuid")
  id: string;

  /** Encrypted when stored (NAME_COLUMNS). */
  @Column({ type: "text" })
  name: string;

  @Column({ type: "varchar", length: 3 })
  currency: string;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  /** The version of the name and currency only, for If-Match. Set by the service. */
  @Column({ name: "updated_at", type: "timestamptz", default: () => "now()" })
  updatedAt: Date;

  /** The last change to anything in the group. */
  @Column({ name: "last_used_at", type: "timestamptz", default: () => "now()" })
  lastUsedAt: Date;
}
