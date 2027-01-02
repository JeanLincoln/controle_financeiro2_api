export const MAX_INSTALLMENTS = 120;
export const MAX_TRANSACTION_AMOUNT = 99999999.99;
const MAX_CALENDAR_YEAR = 9999;

interface InstallmentScheduleParams {
  total: number;
  count: number;
  firstDate: string;
}

export function calendarDate({ value }: { value: string }): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new Error("Use uma data no formato YYYY-MM-DD.");
  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value ||
    date.getUTCFullYear() < 1900 ||
    date.getUTCFullYear() > MAX_CALENDAR_YEAR
  ) {
    throw new Error("Data inválida.");
  }
  return date;
}

export function monthlyDate({
  firstDate,
  offset
}: {
  firstDate: string;
  offset: number;
}): Date {
  return dateInMonth({ first: calendarDate({ value: firstDate }), offset });
}

function dateInMonth({ first, offset }: { first: Date; offset: number }): Date {
  const target = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + offset, 1)
  );
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)
  ).getUTCDate();
  target.setUTCDate(Math.min(first.getUTCDate(), lastDay));
  if (target.getUTCFullYear() > MAX_CALENDAR_YEAR)
    throw new Error("Cronograma ultrapassa o limite de datas.");
  return target;
}

export function hasCentPrecision({ amount }: { amount: number }): boolean {
  return /^-?\d+(?:\.\d{1,2})?$/.test(amount.toString());
}

export function amountInCents({ amount }: { amount: number }): number {
  if (
    amount < 0.01 ||
    amount > MAX_TRANSACTION_AMOUNT ||
    !hasCentPrecision({ amount })
  ) {
    throw new Error(
      "Informe um valor entre 0,01 e 99.999.999,99, com até duas casas decimais."
    );
  }
  return Math.round(amount * 100);
}

export function installmentSchedule({
  total,
  count,
  firstDate
}: InstallmentScheduleParams) {
  const totalInCents = amountInCents({ amount: total });
  if (
    !Number.isInteger(count) ||
    count < 2 ||
    count > MAX_INSTALLMENTS ||
    totalInCents < count
  ) {
    throw new Error(
      "Informe de 2 a 120 parcelas, com pelo menos R$ 0,01 em cada parcela."
    );
  }
  const first = calendarDate({ value: firstDate });
  return distributeInstallmentAmount({ totalInCents, count }).map(
    (amount, index) => ({
      installmentNumber: index + 1,
      amount,
      transactionDate: dateInMonth({ first, offset: index })
    })
  );
}

export function distributeInstallmentAmount({
  totalInCents,
  count
}: {
  totalInCents: number;
  count: number;
}): number[] {
  if (totalInCents < count) {
    throw new Error("Cada parcela deve valer pelo menos R$ 0,01.");
  }
  const base = Math.floor(totalInCents / count);
  const remainder = totalInCents % count;
  return Array.from(
    { length: count },
    (_, index) => (base + (index < remainder ? 1 : 0)) / 100
  );
}
