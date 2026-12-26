import type { BusinessPersonRole } from "@flump/api-contract";
import { Check, Column, CreateDateColumn, Entity, Index, PrimaryColumn } from "typeorm";

@Entity("business_members")
@Index("UQ_business_members_user", ["memberUserId"], { unique: true })
@Index("UQ_business_members_invite", ["inviteTokenHash"], { unique: true })
@Index("UQ_business_members_business", ["id", "businessId"], { unique: true })
@Index("IDX_business_members_business", ["businessId"])
@Check("CHK_business_members_role", `"role" IN ('director', 'bookkeeper')`)
@Check(
  "CHK_business_members_invite",
  `("invite_token_hash" IS NULL) = ("invite_expires_at" IS NULL) AND ("invite_token_hash" IS NULL OR "member_user_id" IS NULL)`,
)
@Check("CHK_business_members_left", `"left_at" IS NULL OR "member_user_id" IS NULL`)
export class BusinessMember {
  @PrimaryColumn("uuid")
  id: string;

  @Column({ name: "business_id", type: "uuid" })
  businessId: string;

  @Column({ name: "member_user_id", type: "varchar", nullable: true })
  memberUserId: string | null;

  @Column({ type: "text" })
  name: string;

  @Column({ type: "varchar", length: 12 })
  role: BusinessPersonRole;

  @Column({ name: "joined_at", type: "timestamptz", nullable: true })
  joinedAt: Date | null;

  @Column({ name: "left_at", type: "timestamptz", nullable: true })
  leftAt: Date | null;

  @Column({ name: "invite_token_hash", type: "varchar", length: 64, nullable: true })
  inviteTokenHash: string | null;

  @Column({ name: "invite_expires_at", type: "timestamptz", nullable: true })
  inviteExpiresAt: Date | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  /** The version, for If-Match. Set by the service. */
  @Column({ name: "updated_at", type: "timestamptz", default: () => "now()" })
  updatedAt: Date;
}
