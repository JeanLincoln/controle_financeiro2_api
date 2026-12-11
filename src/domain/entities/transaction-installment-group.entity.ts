import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn
} from "typeorm";
import { User } from "./user.entity";

@Entity("transaction_installment_groups")
export class TransactionInstallmentGroup {
  @PrimaryGeneratedColumn({ unsigned: true }) id: number;

  @Column({ name: "user_id", type: "int", unsigned: true }) userId: number;

  @Column({
    name: "original_total_amount",
    type: "decimal",
    precision: 10,
    scale: 2,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => Number(value)
    }
  })
  originalTotalAmount: number;

  @Column({ name: "installments_count", type: "int", unsigned: true })
  installmentsCount: number;

  @Column({ name: "first_transaction_date", type: "date" })
  firstTransactionDate: string;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user: User;
}
