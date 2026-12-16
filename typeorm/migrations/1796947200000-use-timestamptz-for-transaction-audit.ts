import { MigrationInterface, QueryRunner } from "typeorm";

export class UseTimestamptzForTransactionAudit1796947200000
  implements MigrationInterface
{
  async up(queryRunner: QueryRunner): Promise<void> {
    await this.changeAuditTimestampTypes({ queryRunner, type: "timestamptz" });
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await this.changeAuditTimestampTypes({ queryRunner, type: "timestamp" });
  }

  private async changeAuditTimestampTypes({
    queryRunner,
    type
  }: {
    queryRunner: QueryRunner;
    type: "timestamp" | "timestamptz";
  }): Promise<void> {
    const legacyTimezone = process.env.TRANSACTION_LEGACY_TIMEZONE ?? "UTC";
    const [{ timezone }] = await queryRunner.query(
      "SELECT quote_literal($1::text) AS timezone",
      [legacyTimezone]
    );

    await queryRunner.query(
      `ALTER TABLE "transactions"
        ALTER COLUMN "created_at" TYPE ${type} USING "created_at" AT TIME ZONE ${timezone},
        ALTER COLUMN "updated_at" TYPE ${type} USING "updated_at" AT TIME ZONE ${timezone}`
    );
  }
}
