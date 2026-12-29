import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn
} from "typeorm";
import { User } from "./user.entity";

@Entity("payment_methods")
@Unique("uq_payment_methods_id_user", ["id", "userId"])
@Unique("uq_payment_methods_user_default", ["userId", "defaultCode"])
@Index("uq_payment_methods_active_name", ["userId", "name"], {
  unique: true,
  where: "is_active = true"
})
export class PaymentMethod {
  @PrimaryGeneratedColumn({ type: "int", unsigned: true })
  id: number;

  @Column({ name: "user_id", type: "int", unsigned: true })
  userId: number;

  @Column({ type: "varchar", length: 100 })
  name: string;

  @Column({ type: "varchar", length: 7, default: "#6b7280" })
  color: string;

  @Column({ type: "varchar", length: 255, default: "Wallet" })
  icon: string;

  @Column({
    name: "default_code",
    type: "varchar",
    length: 32,
    nullable: true
  })
  defaultCode: string | null;

  @Column({ name: "is_active", type: "boolean", default: true })
  isActive: boolean;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;

  @ManyToOne(() => User, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({
    name: "user_id",
    foreignKeyConstraintName: "fk_payment_methods_user"
  })
  user: User;
}
