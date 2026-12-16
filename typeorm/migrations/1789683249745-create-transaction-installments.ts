import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableCheck,
  TableColumn,
  TableForeignKey,
  TableIndex,
  TableUnique
} from "typeorm";

export class CreateTransactionInstallments1789683249745
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.changeTransactionDateType(queryRunner, "timestamptz");

    await queryRunner.createTable(
      new Table({
        name: "transaction_installment_groups",
        columns: [
          {
            name: "id",
            type: "int",
            unsigned: true,
            isPrimary: true,
            isGenerated: true,
            generationStrategy: "increment"
          },
          { name: "user_id", type: "int", unsigned: true },
          {
            name: "original_total_amount",
            type: "decimal",
            precision: 10,
            scale: 2
          },
          { name: "installments_count", type: "int", unsigned: true },
          { name: "first_transaction_date", type: "date" },
          {
            name: "created_at",
            type: "timestamptz",
            default: "CURRENT_TIMESTAMP"
          },
          {
            name: "updated_at",
            type: "timestamptz",
            default: "CURRENT_TIMESTAMP"
          }
        ]
      })
    );

    await queryRunner.createForeignKey(
      "transaction_installment_groups",
      new TableForeignKey({
        columnNames: ["user_id"],
        referencedTableName: "users",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE"
      })
    );
    await queryRunner.createCheckConstraint(
      "transaction_installment_groups",
      new TableCheck({
        expression: '"original_total_amount" > 0'
      })
    );
    await queryRunner.createCheckConstraint(
      "transaction_installment_groups",
      new TableCheck({
        expression: '"installments_count" BETWEEN 2 AND 120'
      })
    );
    await queryRunner.createUniqueConstraint(
      "transaction_installment_groups",
      new TableUnique({ columnNames: ["id", "user_id"] })
    );
    await queryRunner.createIndex(
      "transaction_installment_groups",
      new TableIndex({
        name: "IDX_installment_groups_user",
        columnNames: ["user_id"]
      })
    );

    await queryRunner.addColumn(
      "transactions",
      new TableColumn({
        name: "installment_group_id",
        type: "int",
        isNullable: true
      })
    );
    await queryRunner.addColumn(
      "transactions",
      new TableColumn({
        name: "installment_number",
        type: "int",
        isNullable: true
      })
    );
    await queryRunner.createForeignKey(
      "transactions",
      new TableForeignKey({
        name: "FK_transaction_installment_owner",
        columnNames: ["installment_group_id", "user_id"],
        referencedTableName: "transaction_installment_groups",
        referencedColumnNames: ["id", "user_id"],
        onDelete: "NO ACTION"
      })
    );
    await queryRunner.createCheckConstraint(
      "transactions",
      new TableCheck({
        name: "CHK_transaction_installment",
        expression:
          '("installment_group_id" IS NULL AND "installment_number" IS NULL) OR ' +
          '("installment_group_id" IS NOT NULL AND "installment_number" IS NOT NULL AND "installment_number" BETWEEN 1 AND 120)'
      })
    );
    await queryRunner.createUniqueConstraint(
      "transactions",
      new TableUnique({
        name: "UQ_transaction_installment",
        columnNames: ["installment_group_id", "installment_number"]
      })
    );
    await queryRunner.createIndex(
      "transactions",
      new TableIndex({
        name: "IDX_transactions_user_date",
        columnNames: ["user_id", "transaction_date"]
      })
    );

    await queryRunner.createTable(
      new Table({
        name: "transaction_creation_requests",
        columns: [
          { name: "user_id", type: "int", isPrimary: true },
          { name: "request_key", type: "uuid", isPrimary: true },
          { name: "payload_hash", type: "varchar", length: "64" },
          { name: "operation", type: "varchar", length: "16" },
          { name: "response_body", type: "jsonb", isNullable: true },
          {
            name: "created_at",
            type: "timestamptz",
            default: "CURRENT_TIMESTAMP"
          }
        ]
      })
    );
    await queryRunner.createIndex(
      "transaction_creation_requests",
      new TableIndex({
        name: "IDX_transaction_creation_requests_recent",
        columnNames: ["user_id", "payload_hash", "created_at"]
      })
    );
    await queryRunner.createForeignKey(
      "transaction_creation_requests",
      new TableForeignKey({
        columnNames: ["user_id"],
        referencedTableName: "users",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE"
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("transaction_creation_requests");
    await queryRunner.dropIndex("transactions", "IDX_transactions_user_date");
    await queryRunner.dropUniqueConstraint(
      "transactions",
      "UQ_transaction_installment"
    );
    await queryRunner.dropCheckConstraint(
      "transactions",
      "CHK_transaction_installment"
    );
    await queryRunner.dropForeignKey(
      "transactions",
      "FK_transaction_installment_owner"
    );
    await queryRunner.dropColumn("transactions", "installment_number");
    await queryRunner.dropColumn("transactions", "installment_group_id");
    await queryRunner.dropTable("transaction_installment_groups");
    await this.changeTransactionDateType(queryRunner, "timestamp");
  }

  private async changeTransactionDateType(
    queryRunner: QueryRunner,
    type: "timestamp" | "timestamptz"
  ): Promise<void> {
    const legacyTimezone =
      process.env.TRANSACTION_LEGACY_TIMEZONE ??
      Intl.DateTimeFormat().resolvedOptions().timeZone;
    const [{ timezone }] = await queryRunner.query(
      "SELECT quote_literal($1::text) AS timezone",
      [legacyTimezone]
    );

    await queryRunner.query(
      `ALTER TABLE "transactions" ALTER COLUMN "transaction_date" TYPE ${type} USING "transaction_date" AT TIME ZONE ${timezone}`
    );
  }
}
