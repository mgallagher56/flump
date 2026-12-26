import { DEFAULT_CURRENCY } from "@flump/format";
import { Column, CreateDateColumn, Index, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

export abstract class PersonColumns {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id", unique: true })
  userId: string;

  @Column({ name: "first_name", type: "varchar", nullable: true })
  firstName: string | null;

  @Column({ name: "last_name", type: "varchar", nullable: true })
  lastName: string | null;

  @Column({ name: "avatar_url", type: "text", nullable: true })
  avatarUrl: string | null;

  @Column({ default: DEFAULT_CURRENCY })
  currency: string;

  @Column({ default: "GB" })
  country: string;

  @Column({ name: "onboarding_completed", default: false })
  onboardingCompleted: boolean;

  /**
   * Last authenticated request, at day precision (BE-06, ruling D4: accounts inactive for 24 months
   * are due for erasure). Written by LastActiveInterceptor; new rows start at now().
   */
  @Index("IDX_user_profiles_last_active_at")
  @Column({ name: "last_active_at", type: "timestamptz", default: () => "now()" })
  lastActiveAt: Date;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
