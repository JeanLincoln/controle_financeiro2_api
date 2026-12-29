import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  ManyToOne,
  JoinColumn,
  ManyToMany,
  Check,
  Index,
  Unique
} from "typeorm";
import { SubCategory } from "./sub-category.entity";
import { User } from "./user.entity";
import { Transaction } from "./transaction.entity";

@Entity("categories")
@Unique("uq_categories_id_user", ["id", "userId"])
@Check("ck_categories_parent_not_self", "parent_id <> id")
@Index("IDX_categories_user", ["userId"])
@Index("idx_categories_owner_parent", ["userId", "parentId"])
@Index("uq_categories_active_root_name", ["userId", "normalizedName"], {
  unique: true,
  where: "parent_id IS NULL AND archived_at IS NULL"
})
@Index(
  "uq_categories_active_sibling_name",
  ["userId", "parentId", "normalizedName"],
  {
    unique: true,
    where: "parent_id IS NOT NULL AND archived_at IS NULL"
  }
)
export class Category {
  @PrimaryGeneratedColumn({
    type: "int",
    unsigned: true
  })
  id: number;

  @Column({ name: "user_id", type: "int", unsigned: true, select: false })
  userId: number;

  @Column({ name: "parent_id", type: "int", nullable: true, select: false })
  parentId?: number | null;

  @Column({
    name: "archived_at",
    type: "timestamptz",
    nullable: true,
    select: false
  })
  archivedAt?: Date | null;

  @Column({
    type: "varchar",
    length: 100
  })
  name: string;

  @Column({
    name: "normalized_name",
    type: "text",
    select: false,
    insert: false,
    update: false
  })
  normalizedName?: string;

  @Column({
    type: "text",
    nullable: true
  })
  description: string | null;

  @Column({
    type: "varchar",
    length: 7,
    nullable: true
  })
  color: string | null;

  @Column({
    type: "varchar",
    length: 255,
    nullable: true
  })
  icon: string | null;

  @CreateDateColumn({
    name: "created_at",
    type: "timestamp",
    default: () => "CURRENT_TIMESTAMP"
  })
  createdAt: Date;

  @UpdateDateColumn({
    name: "updated_at",
    type: "timestamp",
    default: null
  })
  updatedAt: Date;

  @ManyToOne(() => User, (user) => user.categories, {
    nullable: false,
    onDelete: "CASCADE"
  })
  @JoinColumn({ name: "user_id" })
  user: User;

  @ManyToOne(() => Category, (category) => category.children, {
    nullable: true,
    onDelete: "RESTRICT"
  })
  @JoinColumn([
    {
      name: "parent_id",
      referencedColumnName: "id",
      foreignKeyConstraintName: "fk_categories_parent_owner"
    },
    { name: "user_id", referencedColumnName: "userId" }
  ])
  parent?: Category | null;

  @OneToMany(() => Category, (category) => category.parent)
  children?: Category[];

  @ManyToMany(() => Transaction, (transaction) => transaction.categories, {
    onDelete: "RESTRICT"
  })
  transactions: Transaction[];

  @OneToMany(() => SubCategory, (subCategory) => subCategory.category)
  subCategories: SubCategory[];
}
