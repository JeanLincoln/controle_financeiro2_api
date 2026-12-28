import { MigrationInterface, QueryRunner } from "typeorm";

export class RenameFinancialCommandReceipts1798489962037
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.renameTable(
      "transaction_creation_requests",
      "financial_command_receipts"
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.renameTable(
      "financial_command_receipts",
      "transaction_creation_requests"
    );
  }
}
