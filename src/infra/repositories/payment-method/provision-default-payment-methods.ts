import type { EntityManager } from "typeorm";

export async function provisionDefaultPaymentMethods({
  manager,
  userId
}: {
  manager: EntityManager;
  userId: number;
}): Promise<void> {
  await manager.query(
    `INSERT INTO payment_methods (user_id, default_code, name, color, icon)
     VALUES
       ($1, 'PIX', 'Pix', '#06b6d4', 'QrCode'),
       ($1, 'CREDIT_CARD', 'Cartão de crédito', '#3b82f6', 'CreditCard'),
       ($1, 'DEBIT_CARD', 'Cartão de débito', '#8b5cf6', 'WalletCards'),
       ($1, 'CASH', 'Dinheiro', '#22c55e', 'Banknote'),
       ($1, 'FOOD_VOUCHER', 'Vale-alimentação', '#f97316', 'Utensils')
     ON CONFLICT (user_id, default_code) DO NOTHING`,
    [userId]
  );
}
