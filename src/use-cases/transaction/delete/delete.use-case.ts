import {
  InstallmentRepositoryError,
  InstallmentScope,
  TransactionRepository
} from "@domain/repositories/transaction.repository";
import { Injectable, NotFoundException } from "@nestjs/common";
import { FindTransactionByIdUseCase } from "@use-cases/transaction/find-by-id/find-by-id.use-case";

interface DeleteTransactionInput {
  userId: number;
  transactionId: number;
  scope?: InstallmentScope;
}

@Injectable()
export class DeleteTransactionUseCase {
  constructor(
    private readonly transactionsRepository: TransactionRepository,
    private readonly findTransactionByIdUseCase: FindTransactionByIdUseCase
  ) {}

  async execute({
    userId,
    transactionId,
    scope = InstallmentScope.SINGLE
  }: DeleteTransactionInput): Promise<void> {
    const transaction = await this.findTransactionByIdUseCase.execute({
      userId,
      transactionId
    });

    if (transaction.installmentGroupId == null) {
      return this.transactionsRepository.delete({ transaction });
    }

    try {
      await this.transactionsRepository.deleteInstallments({
        userId,
        transaction,
        scope
      });
    } catch (error) {
      if (
        !(error instanceof InstallmentRepositoryError) ||
        error.kind !== "notFound"
      )
        throw error;
      throw new NotFoundException({ message: error.message });
    }
  }
}
