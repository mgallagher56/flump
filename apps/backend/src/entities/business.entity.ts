import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * The company a person keeps costs for. One each. It never counts in their own money. Its costs and
 * payments belong to it, not to a person: whose they are is read from here.
 */
@Entity("businesses")
@Index("IDX_businesses_user", ["userId"], { unique: true })
export class Business {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  /** Its owner. */
  @Column({ name: "user_id", type: "varchar" })
  userId: string;

  @Column({ type: "varchar", length: 120 })
  name: string;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  /** The version, for If-Match. Set by the service. */
  @Column({ name: "updated_at", type: "timestamptz", default: () => "now()" })
  updatedAt: Date;
}
