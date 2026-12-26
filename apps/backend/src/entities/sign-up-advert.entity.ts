import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

/**
 * The advert that brought somebody to their account (AddSignUpAdverts1799040000000). No row for
 * anyone who came another way or pressed "Reject", and none once they take it away in Settings.
 */
@Entity("sign_up_adverts")
export class SignUpAdvert {
  @PrimaryColumn({ name: "user_id", type: "varchar" })
  userId: string;

  /** One of `ADVERTS` in `@flump/product`: the same for everyone who saw that advert. */
  @Column({ type: "varchar", length: 40 })
  advert: string;

  /** They pressed "Accept" on the website. False when they were not asked or did not answer. */
  @Column({ type: "boolean" })
  accepted: boolean;

  @CreateDateColumn({ name: "saved_at", type: "timestamptz" })
  savedAt: Date;
}
