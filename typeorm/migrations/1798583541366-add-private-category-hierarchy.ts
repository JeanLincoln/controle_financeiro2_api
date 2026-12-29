import {
  MigrationInterface,
  QueryRunner,
  TableCheck,
  TableColumn,
  TableForeignKey,
  TableIndex,
  TableUnique
} from "typeorm";

export class AddPrivateCategoryHierarchy1798583541366
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumns("categories", [
      new TableColumn({ name: "parent_id", type: "int", isNullable: true }),
      new TableColumn({
        name: "archived_at",
        type: "timestamptz",
        isNullable: true
      }),
      new TableColumn({
        name: "normalized_name",
        type: "text",
        isNullable: true
      })
    ]);
    await queryRunner.createUniqueConstraint(
      "categories",
      new TableUnique({
        name: "uq_categories_id_user",
        columnNames: ["id", "user_id"]
      })
    );
    await queryRunner.createCheckConstraint(
      "categories",
      new TableCheck({
        name: "ck_categories_parent_not_self",
        expression: "parent_id <> id"
      })
    );
    await queryRunner.createForeignKey(
      "categories",
      new TableForeignKey({
        name: "fk_categories_parent_owner",
        columnNames: ["parent_id", "user_id"],
        referencedTableName: "categories",
        referencedColumnNames: ["id", "user_id"],
        onDelete: "RESTRICT"
      })
    );
    await this.createCategoryNameIndexes(queryRunner);
    await queryRunner.createUniqueConstraint(
      "transactions_categories",
      new TableUnique({
        name: "uq_transactions_categories_pair",
        columnNames: ["transaction_id", "category_id"]
      })
    );
    await this.setTransactionCategoryDeleteAction(queryRunner, "RESTRICT");
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await this.setTransactionCategoryDeleteAction(queryRunner, "CASCADE");
    await queryRunner.dropUniqueConstraint(
      "transactions_categories",
      "uq_transactions_categories_pair"
    );
    await queryRunner.dropIndex("categories", "uq_categories_active_root_name");
    await queryRunner.dropIndex(
      "categories",
      "uq_categories_active_sibling_name"
    );
    await queryRunner.dropIndex("categories", "idx_categories_owner_parent");
    await queryRunner.query(
      'DROP TRIGGER "trg_categories_normalized_name" ON "categories"'
    );
    await queryRunner.query(
      "DROP FUNCTION public.set_category_normalized_name()"
    );
    await queryRunner.dropForeignKey(
      "categories",
      "fk_categories_parent_owner"
    );
    await queryRunner.dropCheckConstraint(
      "categories",
      "ck_categories_parent_not_self"
    );
    await queryRunner.dropUniqueConstraint(
      "categories",
      "uq_categories_id_user"
    );
    await queryRunner.dropColumns("categories", [
      "parent_id",
      "archived_at",
      "normalized_name"
    ]);
  }

  private async createCategoryNameIndexes(
    queryRunner: QueryRunner
  ): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION public.set_category_normalized_name()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      BEGIN
        NEW.normalized_name := lower(btrim(regexp_replace(
          public.unaccent('public.unaccent'::regdictionary, NEW.name),
          '[[:space:]]+', ' ', 'g'
        )));
        RETURN NEW;
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER "trg_categories_normalized_name"
      BEFORE INSERT OR UPDATE OF "name", "normalized_name" ON "categories"
      FOR EACH ROW EXECUTE FUNCTION public.set_category_normalized_name()
    `);
    await queryRunner.query(
      'UPDATE "categories" SET "normalized_name" = "name"'
    );
    await queryRunner.query(
      'ALTER TABLE "categories" ALTER COLUMN "normalized_name" SET NOT NULL'
    );
    await queryRunner.createIndices("categories", [
      new TableIndex({
        name: "idx_categories_owner_parent",
        columnNames: ["user_id", "parent_id"]
      }),
      new TableIndex({
        name: "uq_categories_active_root_name",
        columnNames: ["user_id", "normalized_name"],
        isUnique: true,
        where: "parent_id IS NULL AND archived_at IS NULL"
      }),
      new TableIndex({
        name: "uq_categories_active_sibling_name",
        columnNames: ["user_id", "parent_id", "normalized_name"],
        isUnique: true,
        where: "parent_id IS NOT NULL AND archived_at IS NULL"
      })
    ]);
  }

  private async setTransactionCategoryDeleteAction(
    queryRunner: QueryRunner,
    onDelete: "RESTRICT" | "CASCADE"
  ): Promise<void> {
    const table = await queryRunner.getTable("transactions_categories");
    const categoryForeignKey = table?.foreignKeys.find(
      ({ columnNames }) =>
        columnNames.length === 1 && columnNames[0] === "category_id"
    );
    if (!categoryForeignKey) {
      throw new Error(
        "Foreign key transactions_categories.category_id not found"
      );
    }

    const replacement = categoryForeignKey.clone();
    replacement.onDelete = onDelete;
    await queryRunner.dropForeignKey(
      "transactions_categories",
      categoryForeignKey
    );
    await queryRunner.createForeignKey("transactions_categories", replacement);
  }
}
