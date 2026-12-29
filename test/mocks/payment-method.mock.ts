import type { PaymentMethod } from "@domain/entities/payment-method.entity";
import { USER_MOCK, USER_MOCK_2 } from "./user.mock";

export const PAYMENT_METHOD_MOCK: PaymentMethod = {
  id: 101,
  userId: USER_MOCK.id,
  user: USER_MOCK,
  name: "Pix",
  color: "#06b6d4",
  icon: "QrCode",
  defaultCode: "PIX",
  isActive: true,
  createdAt: new Date("2025-01-01"),
  updatedAt: new Date("2025-01-01")
};

export const OTHER_PAYMENT_METHOD_MOCK: PaymentMethod = {
  ...PAYMENT_METHOD_MOCK,
  id: 102,
  userId: USER_MOCK_2.id,
  user: USER_MOCK_2
};
