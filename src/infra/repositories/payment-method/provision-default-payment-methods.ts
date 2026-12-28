import type { EntityManager } from "typeorm";

export async function provisionDefaultPaymentMethods({
  manager,
  userId
}: {
  manager: EntityManager;
  userId: number;
}): Promise<void> {
  await manager.query(
    `INSERT INTO payment_methods (user_id, default_code, name)
     VALUES
       ($1, 'PIX', 'Pix'),
       ($1, 'CREDIT_CARD', 'Cartão de crédito'),
       ($1, 'DEBIT_CARD', 'Cartão de débito'),
       ($1, 'CASH', 'Dinheiro'),
       ($1, 'FOOD_VOUCHER', 'Vale-alimentação')
     ON CONFLICT (user_id, default_code) DO NOTHING`,
    [userId]
  );
}
