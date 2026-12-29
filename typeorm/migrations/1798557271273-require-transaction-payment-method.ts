import {
  MigrationInterface,
  QueryRunner,
  TableColumn,
  TableForeignKey,
  TableIndex,
  TableUnique
} from "typeorm";

export class RequireTransactionPaymentMethod1798557271273
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      "transactions",
      new TableColumn({ name: "payment_method_id", type: "int" })
    );
    await queryRunner.createUniqueConstraint(
      "payment_methods",
      new TableUnique({
        name: "uq_payment_methods_id_user",
        columnNames: ["id", "user_id"]
      })
    );
    await queryRunner.createForeignKey(
      "transactions",
      new TableForeignKey({
        name: "fk_transactions_payment_method_owner",
        columnNames: ["payment_method_id", "user_id"],
        referencedTableName: "payment_methods",
        referencedColumnNames: ["id", "user_id"],
        onDelete: "NO ACTION"
      })
    );
    await queryRunner.createIndex(
      "transactions",
      new TableIndex({
        name: "idx_transactions_payment_method",
        columnNames: ["payment_method_id", "user_id"]
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropForeignKey(
      "transactions",
      "fk_transactions_payment_method_owner"
    );
    await queryRunner.dropIndex(
      "transactions",
      "idx_transactions_payment_method"
    );
    await queryRunner.dropColumn("transactions", "payment_method_id");
    await queryRunner.dropUniqueConstraint(
      "payment_methods",
      "uq_payment_methods_id_user"
    );
  }
}
