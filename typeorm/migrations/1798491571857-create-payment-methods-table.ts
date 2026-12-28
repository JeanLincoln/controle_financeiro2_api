import { MigrationInterface, QueryRunner, Table } from "typeorm";

export class CreatePaymentMethodsTable1798491571857
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: "payment_methods",
        columns: [
          {
            name: "id",
            type: "int",
            isPrimary: true,
            isGenerated: true,
            unsigned: true,
            generationStrategy: "increment"
          },
          { name: "user_id", type: "int", unsigned: true },
          { name: "name", type: "varchar", length: "100" },
          {
            name: "default_code",
            type: "varchar",
            length: "32",
            isNullable: true
          },
          { name: "is_active", type: "boolean", default: true },
          {
            name: "created_at",
            type: "timestamptz",
            default: "now()"
          },
          {
            name: "updated_at",
            type: "timestamptz",
            default: "now()"
          }
        ],
        foreignKeys: [
          {
            name: "fk_payment_methods_user",
            columnNames: ["user_id"],
            referencedTableName: "users",
            referencedColumnNames: ["id"],
            onDelete: "CASCADE"
          }
        ],
        uniques: [
          {
            name: "uq_payment_methods_user_default",
            columnNames: ["user_id", "default_code"]
          }
        ],
        indices: [
          {
            name: "uq_payment_methods_active_name",
            columnNames: ["user_id", "name"],
            isUnique: true,
            where: "is_active = true"
          }
        ]
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("payment_methods");
  }
}
