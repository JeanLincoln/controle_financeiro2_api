import { Transaction } from "@domain/entities/transaction.entity";
import { TransactionRepository } from "@domain/repositories/transaction.repository";
import {
  ForbiddenException,
  Injectable,
  NotFoundException
} from "@nestjs/common";

@Injectable()
export class FindTransactionByIdUseCase {
  constructor(private readonly transactionRepository: TransactionRepository) {}

  async execute({
    userId,
    transactionId
  }: {
    userId: number;
    transactionId: number;
  }): Promise<Transaction> {
    const transaction = await this.transactionRepository.findById({
      transactionId
    });
    if (!transaction) {
      throw new NotFoundException({
        message: "Some transactions were not found, please try again"
      });
    }

    if (transaction.user.id !== userId) {
      throw new ForbiddenException({
        message:
          "You are not allowed to access one or more of these transactions"
      });
    }

    return transaction;
  }
}
