import {
  PaymentMethodReference,
  PaymentMethodRepository
} from "@domain/repositories/payment-method.repository";
import { Injectable, NotFoundException } from "@nestjs/common";

@Injectable()
export class ArchivePaymentMethodUseCase {
  constructor(
    private readonly paymentMethodRepository: PaymentMethodRepository
  ) {}

  async execute(reference: PaymentMethodReference): Promise<void> {
    const archived = await this.paymentMethodRepository.archive(reference);
    if (!archived) {
      throw new NotFoundException("Método de pagamento não encontrado.");
    }
  }
}
