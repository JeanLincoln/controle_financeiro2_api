import {
  CommonPaginationParams,
  PaginatedResult
} from "@domain/entities/common/pagination.entity";
import {
  PaymentMethodItem,
  PaymentMethodRepository
} from "@domain/repositories/payment-method.repository";
import { Injectable } from "@nestjs/common";
import { PaginationUseCase } from "@use-cases/common/pagination/pagination.use-case";

@Injectable()
export class FindAllPaymentMethodUseCase {
  constructor(
    private readonly paymentMethodRepository: PaymentMethodRepository,
    private readonly paginationUseCase: PaginationUseCase
  ) {}

  async execute({
    userId,
    includeArchived,
    page,
    limit
  }: CommonPaginationParams & {
    userId: number;
    includeArchived: boolean;
  }): Promise<PaginatedResult<PaymentMethodItem>> {
    const { paginationParams, repositoryParams, createPaginationResult } =
      await this.paginationUseCase.execute(page, limit);
    const { data, total } = await this.paymentMethodRepository.findAll({
      userId,
      includeArchived,
      ...repositoryParams
    });

    return createPaginationResult(data, paginationParams, total);
  }
}
