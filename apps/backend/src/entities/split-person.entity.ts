import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * One person in a group. `memberUserId` is set only for someone in the group with their own Flump
 * account, and it is what lets them see and change the group. Everyone else is a name somebody
 * typed. The row belongs to the group, so it outlives the person's account: the name is then null
 * and shows as "Former member".
 */
@Entity("split_people")
@Index("UQ_split_people_user_group", ["memberUserId", "groupId"], { unique: true })
@Index("IDX_split_people_group", ["groupId"])
export class SplitPerson {
  @PrimaryColumn("uuid")
  id: string;

  /** Foreign key to `split_groups.id` (`ON DELETE CASCADE`), declared in the migration. */
  @Column({ name: "group_id", type: "uuid" })
  groupId: string;

  @Column({ name: "member_user_id", type: "varchar", nullable: true })
  memberUserId: string | null;

  /** When the person with this account came in. Null while nobody's account is here. */
  @Column({ name: "joined_at", type: "timestamptz", nullable: true })
  joinedAt: Date | null;

  /** Encrypted when stored (NAME_COLUMNS). */
  @Column({ type: "text", nullable: true })
  name: string | null;

  /** Left out of new costs. They stay in the costs they were part of. */
  @Column({ name: "has_left", type: "boolean", default: false })
  hasLeft: boolean;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @Column({ name: "updated_at", type: "timestamptz", default: () => "now()" })
  updatedAt: Date;
}
