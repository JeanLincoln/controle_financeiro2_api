import {
  MonthlyTransactionTotals,
  TransactionRepository
} from "@domain/repositories/transaction.repository";
import { Injectable } from "@nestjs/common";

export interface CurrentBalance {
  currentMonth: {
    totalExpenses: number;
    totalIncomes: number;
    totalBalance: number;
    totalTransactions: number;
  };
  lastMonth: {
    totalExpenses: number;
    totalIncomes: number;
    totalBalance: number;
    totalTransactions: number;
  };
  variation: {
    expenses: {
      total: number;
      percentage: number | null;
    };
    incomes: {
      total: number;
      percentage: number | null;
    };
    balance: {
      total: number;
      percentage: number | null;
    };
  };
}

@Injectable()
export class BalanceUseCase {
  constructor(private readonly transactionRepository: TransactionRepository) {}

  async execute(userId: number): Promise<CurrentBalance> {
    const { currentMonth, lastMonth } =
      await this.transactionRepository.getCurrentBalance({ userId });
    const currentBalanceInCents =
      currentMonth.incomesInCents - currentMonth.expensesInCents;
    const lastBalanceInCents =
      lastMonth.incomesInCents - lastMonth.expensesInCents;

    return {
      currentMonth: this.summarizeMonth({
        ...currentMonth,
        balanceInCents: currentBalanceInCents
      }),
      lastMonth: this.summarizeMonth({
        ...lastMonth,
        balanceInCents: lastBalanceInCents
      }),
      variation: {
        expenses: this.compareTotals({
          current: currentMonth.expensesInCents,
          previous: lastMonth.expensesInCents
        }),
        incomes: this.compareTotals({
          current: currentMonth.incomesInCents,
          previous: lastMonth.incomesInCents
        }),
        balance: this.compareTotals({
          current: currentBalanceInCents,
          previous: lastBalanceInCents
        })
      }
    };
  }

  private summarizeMonth({
    expensesInCents,
    incomesInCents,
    balanceInCents,
    transactionCount
  }: MonthlyTransactionTotals & {
    balanceInCents: number;
  }): CurrentBalance["currentMonth"] {
    return {
      totalExpenses: expensesInCents / 100,
      totalIncomes: incomesInCents / 100,
      totalBalance: balanceInCents / 100,
      totalTransactions: transactionCount
    };
  }

  private compareTotals({
    current,
    previous
  }: {
    current: number;
    previous: number;
  }) {
    const difference = current - previous;
    const percentage =
      previous === 0 || (previous > 0 && current === 0)
        ? null
        : Number(((difference / Math.abs(previous)) * 100).toFixed(2));
    return { total: difference / 100, percentage };
  }
}
