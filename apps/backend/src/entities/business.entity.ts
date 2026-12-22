import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, Unique } from "typeorm";

/**
 * The company a person keeps costs for. One each. It never counts in their own money. The pair of id
 * and owner is unique so that a cost's foreign key can cover both.
 */
@Entity("businesses")
@Unique("UQ_businesses_id_user", ["id", "userId"])
@Index("IDX_businesses_user", ["userId"], { unique: true })
export class Business {
  @PrimaryGeneratedColumn("uuid")
  id: string;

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
