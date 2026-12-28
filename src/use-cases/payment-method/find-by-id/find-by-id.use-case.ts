import {
  PaymentMethodItem,
  PaymentMethodReference,
  PaymentMethodRepository
} from "@domain/repositories/payment-method.repository";
import { Injectable, NotFoundException } from "@nestjs/common";

@Injectable()
export class FindPaymentMethodByIdUseCase {
  constructor(
    private readonly paymentMethodRepository: PaymentMethodRepository
  ) {}

  async execute(reference: PaymentMethodReference): Promise<PaymentMethodItem> {
    const method = await this.paymentMethodRepository.findById(reference);
    if (!method) {
      throw new NotFoundException("Método de pagamento não encontrado.");
    }
    return method;
  }
}
