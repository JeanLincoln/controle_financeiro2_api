import {
  PaymentMethodItem,
  PaymentMethodRepository,
  PaymentMethodWriteFields
} from "@domain/repositories/payment-method.repository";
import { ConflictException, Injectable } from "@nestjs/common";

@Injectable()
export class CreatePaymentMethodUseCase {
  constructor(
    private readonly paymentMethodRepository: PaymentMethodRepository
  ) {}

  async execute(
    input: PaymentMethodWriteFields & { userId: number }
  ): Promise<PaymentMethodItem> {
    const method = await this.paymentMethodRepository.create(input);
    if (!method) {
      throw new ConflictException(
        "Já existe um método de pagamento ativo com esse nome."
      );
    }
    return method;
  }
}
