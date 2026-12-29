import {
  PaymentMethodReference,
  PaymentMethodRepository,
  PaymentMethodWriteFields
} from "@domain/repositories/payment-method.repository";
import {
  ConflictException,
  Injectable,
  NotFoundException
} from "@nestjs/common";

@Injectable()
export class UpdatePaymentMethodUseCase {
  constructor(
    private readonly paymentMethodRepository: PaymentMethodRepository
  ) {}

  async execute(
    input: PaymentMethodReference & PaymentMethodWriteFields
  ): Promise<void> {
    const result = await this.paymentMethodRepository.update(input);
    if (result === "nameTaken") {
      throw new ConflictException(
        "Já existe um método de pagamento ativo com esse nome."
      );
    }
    if (result === "notFound") {
      throw new NotFoundException("Método de pagamento ativo não encontrado.");
    }
  }
}
