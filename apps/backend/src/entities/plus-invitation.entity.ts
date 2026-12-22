import { Column, CreateDateColumn, Entity, PrimaryColumn, Unique } from "typeorm";

/**
 * A payer's open link to the second place on their Flump Plus plan for two. Only the SHA-256 hash of
 * the raw token is kept; the token is shown once, to the payer. Nothing about who it is for is
 * stored. One a payer: a new link replaces it. A used or cancelled link is deleted at once, an
 * expired one by the retention job (jobs/retention.ts).
 */
@Entity("plus_invitations")
@Unique("UQ_plus_invitations_token_hash", ["tokenHash"])
export class PlusInvitation {
  @PrimaryColumn({ name: "payer_user_id", type: "varchar" })
  payerUserId: string;

  @Column({ name: "token_hash", type: "varchar" })
  tokenHash: string;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @Column({ name: "expires_at", type: "timestamptz" })
  expiresAt: Date;
}
