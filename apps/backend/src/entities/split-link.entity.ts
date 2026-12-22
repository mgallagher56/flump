import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, Unique } from "typeorm";

/**
 * A group's share link (AddSplitLinks1798475300000), one at most. Anyone holding the token can look
 * at the group. It is found by the token's SHA-256 hash. The token itself is kept too, encrypted, so
 * everyone in the group can send the same link on. Turning the link off deletes the row.
 */
@Entity("split_links")
@Unique("UQ_split_links_token_hash", ["tokenHash"])
@Unique("UQ_split_links_group", ["groupId"])
export class SplitLink {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  /** Foreign key to `split_groups.id` (`ON DELETE CASCADE`), declared in the migration. */
  @Column({ name: "group_id", type: "uuid" })
  groupId: string;

  @Column({ name: "token_hash", type: "varchar", length: 64 })
  tokenHash: string;

  /** Encrypted when stored (NAME_COLUMNS). */
  @Column({ type: "text" })
  token: string;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}
