import { TransactionInstallmentGroup } from "./transaction-installment-group.entity";
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn
} from "typeorm";
import { PaymentMethod } from "./payment-method.entity";
import { Origin } from "./origin.entity";
import { User } from "./user.entity";
import { Category } from "./category.entity";
import { SubCategory } from "./sub-category.entity";

export enum TransactionType {
  INCOME = "INCOME",
  EXPENSE = "EXPENSE"
}

@Entity("transactions")
@Index("idx_transactions_payment_method", ["paymentMethodId", "userId"])
export class Transaction {
  @PrimaryGeneratedColumn({
    type: "int",
    unsigned: true
  })
  id: number;

  @Column({
    type: "varchar",
    length: 255
  })
  name: string;

  @Column({
    type: "varchar",
    length: 255,
    nullable: true
  })
  description: string | null;

  @Column({
    type: "enum",
    enum: TransactionType
  })
  type: TransactionType;

  @Column({
    type: "decimal",
    precision: 10,
    scale: 2,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => parseFloat(value)
    }
  })
  amount: number;

  @Column({
    type: "timestamptz",
    name: "transaction_date"
  })
  transactionDate: Date;

  @Column({
    type: "int",
    unsigned: true,
    name: "user_id"
  })
  userId: number;

  @Column({ name: "payment_method_id", type: "int" })
  paymentMethodId: number;

  @CreateDateColumn({
    name: "created_at",
    type: "timestamptz",
    default: () => "CURRENT_TIMESTAMP"
  })
  createdAt: Date;

  @UpdateDateColumn({
    name: "updated_at",
    type: "timestamptz",
    default: () => "CURRENT_TIMESTAMP"
  })
  updatedAt: Date;

  @Column({ name: "installment_group_id", type: "int", nullable: true })
  installmentGroupId?: number | null;

  @Column({ name: "installment_number", type: "int", nullable: true })
  installmentNumber?: number | null;

  @ManyToOne(() => TransactionInstallmentGroup, { onDelete: "NO ACTION" })
  @JoinColumn([
    {
      name: "installment_group_id",
      referencedColumnName: "id",
      foreignKeyConstraintName: "FK_transaction_installment_owner"
    },
    { name: "user_id", referencedColumnName: "userId" }
  ])
  installmentGroup?: TransactionInstallmentGroup | null;

  @ManyToOne(() => User, (user) => user.transactions)
  @JoinColumn({ name: "user_id" })
  user: User;

  @ManyToOne(() => Origin, (origin) => origin.transactions, {
    onDelete: "NO ACTION"
  })
  @JoinColumn({ name: "origin_id" })
  origin: Origin;

  @ManyToOne(() => PaymentMethod, { nullable: false, onDelete: "NO ACTION" })
  @JoinColumn([
    {
      name: "payment_method_id",
      referencedColumnName: "id",
      foreignKeyConstraintName: "fk_transactions_payment_method_owner"
    },
    { name: "user_id", referencedColumnName: "userId" }
  ])
  paymentMethod: PaymentMethod;

  @ManyToMany(() => Category, (category) => category.transactions)
  @JoinTable({
    name: "transactions_categories",
    joinColumn: {
      name: "transaction_id",
      referencedColumnName: "id"
    },
    inverseJoinColumn: {
      name: "category_id",
      referencedColumnName: "id"
    }
  })
  categories: Category[];

  @ManyToMany(() => SubCategory, (subCategory) => subCategory.transactions)
  @JoinTable({
    name: "transactions_sub_categories",
    joinColumn: {
      name: "transaction_id",
      referencedColumnName: "id"
    },
    inverseJoinColumn: {
      name: "sub_category_id",
      referencedColumnName: "id"
    }
  })
  subCategories: SubCategory[];
}
