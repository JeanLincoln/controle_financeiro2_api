import { FindOriginByIdUseCase } from "@use-cases/origin/find-by-id/find-by-id.use-case";
import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { FindTransactionByIdUseCase } from "@use-cases/transaction/find-by-id/find-by-id.use-case";
import {
  CreateOrUpdateAllTransactionProps,
  TransactionWriteError,
  TransactionRelationIds,
  TransactionRepository
} from "@domain/repositories/transaction.repository";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException
} from "@nestjs/common";

interface UpdateTransactionFields {
  userId: number;
  relationIds: TransactionRelationIds;
  data: CreateOrUpdateAllTransactionProps;
}

@Injectable()
export class UpdateTransactionUseCase {
  constructor(
    private readonly transactionsRepository: TransactionRepository,
    private readonly findTransactionByIdUseCase: FindTransactionByIdUseCase,
    private readonly findOriginByIdUseCase: FindOriginByIdUseCase,
    private readonly findCategoryByIdUseCase: FindCategoryByIdUseCase
  ) {}

  async execute({
    transactionId,
    ...input
  }: UpdateTransactionFields & { transactionId: number }): Promise<void> {
    const transaction = await this.findTransactionByIdUseCase.execute({
      userId: input.userId,
      transactionId
    });
    if (transaction.installmentGroupId != null) {
      throw new ConflictException({
        message: "Edite a compra parcelada pelo parcelamento."
      });
    }
    const update = await this.resolveUpdate(input);
    await this.transactionsRepository
      .update({ ...update, transaction })
      .catch(this.handleWriteError);
  }

  async executeInstallmentGroup({
    groupId,
    ...input
  }: UpdateTransactionFields & { groupId: number }): Promise<void> {
    const update = await this.resolveUpdate(input);
    await this.transactionsRepository
      .updateInstallments({ ...update, groupId })
      .catch(this.handleWriteError);
  }

  private async resolveUpdate({
    userId,
    relationIds,
    data
  }: UpdateTransactionFields) {
    const { originId, paymentMethodId, categoryIds } = relationIds;
    const requestedIds =
      categoryIds === undefined ? undefined : [...new Set(categoryIds)];
    await this.findCategoryByIdUseCase.findAll({
      userId,
      categoriesIds: requestedIds ?? []
    });
    const origin = await this.findOriginByIdUseCase.execute({
      userId,
      originId
    });
    return {
      userId,
      relations: { origin, categoryIds: requestedIds },
      ...(paymentMethodId !== undefined && { paymentMethodId }),
      data
    };
  }

  private handleWriteError(error: unknown): never {
    if (!(error instanceof TransactionWriteError)) throw error;
    if (error.kind === "notFound") {
      throw new NotFoundException({ message: error.message });
    }
    throw new BadRequestException({ message: error.message });
  }
}
