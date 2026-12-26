import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

@Entity("sign_up_adverts")
export class SignUpAdvert {
  @PrimaryColumn({ name: "user_id", type: "varchar" })
  userId: string;

  @Column({ type: "varchar", length: 40 })
  advert: string;

  @Column({ type: "boolean" })
  accepted: boolean;

  @CreateDateColumn({ name: "saved_at", type: "timestamptz" })
  savedAt: Date;
}
