import { Transaction } from "@domain/entities/transaction.entity";
import {
  CreateOrUpdateAllTransactionProps,
  TransactionRelations,
  TransactionWriteError,
  InstallmentScope
} from "@domain/repositories/transaction.repository";
import {
  amountInCents,
  calendarDate,
  distributeInstallmentAmount,
  monthlyDate
} from "./installment-schedule";

interface SelectInstallmentsParams {
  rows: Transaction[];
  current: Transaction;
  scope: InstallmentScope;
}

interface ApplyInstallmentUpdateParams {
  rows: Transaction[];
  relations: Pick<TransactionRelations, "origin">;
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
  relations,
  input,
  paymentMethodId
}: ApplyInstallmentUpdateParams): void {
  const schedule = buildUpdateSchedule({ rows, input });
  for (const [index, row] of rows.entries()) {
    Object.assign(row, relations, {
      name: input.name,
      description: input.description,
      type: input.type,
      amount: schedule[index].amount,
      transactionDate: schedule[index].transactionDate
    });
    if (paymentMethodId !== undefined) row.paymentMethodId = paymentMethodId;
  }
}

function buildUpdateSchedule({
  rows,
  input
}: {
  rows: Transaction[];
  input: CreateOrUpdateAllTransactionProps;
}): { amount: number; transactionDate: Date }[] {
  try {
    const first = rows[0];
    const firstDate = input.transactionDate.toISOString().slice(0, 10);
    calendarDate({ value: firstDate });
    const totalInCents = amountInCents({ amount: input.amount });
    const currentTotalInCents = rows.reduce(
      (total, { amount }) => total + amountInCents({ amount }),
      0
    );
    const amounts =
      totalInCents === currentTotalInCents
        ? rows.map(({ amount }) => amount)
        : distributeInstallmentAmount({ totalInCents, count: rows.length });
    const changeDate =
      firstDate !== first.transactionDate.toISOString().slice(0, 10);
    return rows.map((row, index) => ({
      amount: amounts[index],
      transactionDate: changeDate
        ? monthlyDate({
            firstDate,
            offset: row.installmentNumber! - first.installmentNumber!
          })
        : row.transactionDate
    }));
  } catch (error) {
    throw new TransactionWriteError({
      kind: "badRequest",
      message: (error as Error).message
    });
  }
}
