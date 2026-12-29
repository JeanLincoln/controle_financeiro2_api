import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddPaymentMethodAppearance1798566200523
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumns("payment_methods", [
      new TableColumn({
        name: "color",
        type: "varchar",
        length: "7",
        default: "'#6b7280'"
      }),
      new TableColumn({
        name: "icon",
        type: "varchar",
        length: "255",
        default: "'Wallet'"
      })
    ]);

    await queryRunner.query(`
      UPDATE payment_methods AS method
      SET color = preset.color, icon = preset.icon
      FROM (VALUES
        ('PIX', '#06b6d4', 'QrCode'),
        ('CREDIT_CARD', '#3b82f6', 'CreditCard'),
        ('DEBIT_CARD', '#8b5cf6', 'WalletCards'),
        ('CASH', '#22c55e', 'Banknote'),
        ('FOOD_VOUCHER', '#f97316', 'Utensils')
      ) AS preset(code, color, icon)
      WHERE method.default_code = preset.code
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumns("payment_methods", ["color", "icon"]);
  }
}
