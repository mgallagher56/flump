import { Check, Column, Entity, PrimaryColumn, Unique } from "typeorm";

/**
 * The second person on a Flump Plus plan for two, and who pays. Their Plus is not stored: it is
 * worked out from the payer's own active grant for two (PlanService.getEntitlement). One payer a
 * member and one member a payer, held by the database. Neither person is ever told who the other is.
 */
@Entity("plus_members")
@Unique("UQ_plus_members_payer", ["payerUserId"])
@Check("CHK_plus_members_two_people", `"member_user_id" <> "payer_user_id"`)
export class PlusMember {
  @PrimaryColumn({ name: "member_user_id", type: "varchar" })
  memberUserId: string;

  @Column({ name: "payer_user_id", type: "varchar" })
  payerUserId: string;

  @Column({ name: "joined_at", type: "timestamptz", default: () => "now()" })
  joinedAt: Date;

  /** When the place ends because the payer removed them; null while they have it. */
  @Column({ name: "ends_at", type: "timestamptz", nullable: true })
  endsAt: Date | null;
}
