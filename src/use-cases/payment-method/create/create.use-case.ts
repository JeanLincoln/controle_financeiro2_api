import {
  PaymentMethodItem,
  PaymentMethodRepository
} from "@domain/repositories/payment-method.repository";
import { ConflictException, Injectable } from "@nestjs/common";

@Injectable()
export class CreatePaymentMethodUseCase {
  constructor(
    private readonly paymentMethodRepository: PaymentMethodRepository
  ) {}

  async execute({
    userId,
    name
  }: {
    userId: number;
    name: string;
  }): Promise<PaymentMethodItem> {
    const method = await this.paymentMethodRepository.create({ userId, name });
    if (!method) {
      throw new ConflictException(
        "Já existe um método de pagamento ativo com esse nome."
      );
    }
    return method;
  }
}
