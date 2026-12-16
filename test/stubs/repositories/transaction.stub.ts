import { RepositoryToPaginationReturn } from "@domain/entities/common/pagination.entity";
import { Transaction } from "@domain/entities/transaction.entity";
import {
  TransactionRepository,
  InstallmentCreateResult,
  InstallmentGroupResult,
  type BalanceTransactionTotals
} from "@domain/repositories/transaction.repository";

export class TransactionRepositoryStub implements TransactionRepository {
  create(): Promise<void> {
    return Promise.resolve();
  }

  createInstallments(): Promise<InstallmentCreateResult> {
    return Promise.resolve({ groupId: 1, installmentsCount: 2 });
  }

  findInstallmentGroup(): Promise<InstallmentGroupResult | null> {
    return Promise.resolve(null);
  }

  updateInstallments(): Promise<void> {
    return Promise.resolve();
  }

  deleteInstallments(): Promise<void> {
    return Promise.resolve();
  }

  update(): Promise<void> {
    return Promise.resolve();
  }

  delete(): Promise<void> {
    return Promise.resolve();
  }

  findAll(): Promise<RepositoryToPaginationReturn<Transaction>> {
    return Promise.resolve({ data: [], total: 0 });
  }

  findById(): Promise<Transaction | null> {
    return Promise.resolve(null);
  }

  getCurrentBalance(): Promise<BalanceTransactionTotals> {
    const emptyMonth = {
      expensesInCents: 0,
      incomesInCents: 0,
      transactionCount: 0
    };
    return Promise.resolve({ currentMonth: emptyMonth, lastMonth: emptyMonth });
  }

  getCurrentMonthTopFiveTransactions() {
    return Promise.resolve([]);
  }

  getTransactionGraphData() {
    return Promise.resolve([]);
  }
}
