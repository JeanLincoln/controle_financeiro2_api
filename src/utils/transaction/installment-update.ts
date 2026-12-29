import { Transaction } from "@domain/entities/transaction.entity";
import {
  CreateOrUpdateAllTransactionProps,
  TransactionRelations,
  TransactionWriteError,
  InstallmentScope,
  InstallmentUpdateOptions
} from "@domain/repositories/transaction.repository";
import { monthlyDate } from "./installment-schedule";

interface SelectInstallmentsParams {
  rows: Transaction[];
  current: Transaction;
  scope: InstallmentScope;
}

interface ApplyInstallmentUpdateParams {
  rows: Transaction[];
  options: InstallmentUpdateOptions;
  relations: TransactionRelations;
  input: CreateOrUpdateAllTransactionProps;
  paymentMethodId?: number;
}

export function selectInstallments({
  rows,
  current,
  scope
}: SelectInstallmentsParams): Transaction[] {
  if (scope === InstallmentScope.ALL) return rows;
  if (scope === InstallmentScope.SINGLE) return [current];
  return rows.filter(
    (row) => row.installmentNumber! >= current.installmentNumber!
  );
}

export function applyInstallmentUpdate({
  rows,
  options,
  relations,
  input,
  paymentMethodId
}: ApplyInstallmentUpdateParams): void {
  const single = options.scope === InstallmentScope.SINGLE;
  const changeAmount = single || options.changeAmount;
  const changeDate = single || options.changeDate;
  const firstNumber = rows[0].installmentNumber!;

  for (const row of rows) {
    Object.assign(row, relations, {
      name: input.name,
      description: input.description,
      type: input.type
    });
    if (paymentMethodId !== undefined) row.paymentMethodId = paymentMethodId;
    if (changeAmount) row.amount = input.amount;
    if (changeDate) {
      row.transactionDate = reschedule({
        date: input.transactionDate,
        offset: row.installmentNumber! - firstNumber
      });
    }
  }
}

function reschedule({ date, offset }: { date: Date; offset: number }): Date {
  try {
    return monthlyDate({ firstDate: date.toISOString().slice(0, 10), offset });
  } catch {
    throw new TransactionWriteError({
      kind: "badRequest",
      message: "Cronograma ultrapassa o limite de datas."
    });
  }
}
