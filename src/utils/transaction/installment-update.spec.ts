import {
  Transaction,
  TransactionType
} from "@domain/entities/transaction.entity";
import {
  TransactionWriteError,
  InstallmentScope
} from "@domain/repositories/transaction.repository";
import { ORIGIN_MOCK } from "@test/mocks/origin.mock";
import {
  applyInstallmentUpdate,
  selectInstallments
} from "./installment-update";

function setup() {
  const rows = [1, 3, 4].map((installmentNumber) =>
    Object.assign(new Transaction(), {
      installmentNumber,
      amount: 20,
      transactionDate: new Date("2025-01-01")
    })
  );
  const relations = { origin: ORIGIN_MOCK };
  const input = {
    amount: 25,
    transactionDate: new Date("2025-01-31"),
    type: TransactionType.EXPENSE,
    name: "Compra atualizada",
    description: "Descrição"
  };
  return { rows, relations, input };
}

describe("selectInstallments", () => {
  it.each([
    [InstallmentScope.ALL, [1, 3, 4]],
    [InstallmentScope.SINGLE, [3]],
    [InstallmentScope.THIS_AND_FOLLOWING, [3, 4]]
  ])("selects installment numbers for %s", (scope, numbers) => {
    const { rows } = setup();
    const result = selectInstallments({ rows, current: rows[1], scope });
    expect(result.map(({ installmentNumber }) => installmentNumber)).toEqual(
      numbers
    );
  });
});

describe("applyInstallmentUpdate", () => {
  it("updates shared fields and recalculates the total and schedule for every installment", () => {
    const { rows, relations, input } = setup();
    applyInstallmentUpdate({ rows, relations, input });
    expect(rows.map(({ amount }) => amount)).toEqual([8.34, 8.33, 8.33]);
    expect(
      rows.map(({ transactionDate }) => transactionDate.toISOString())
    ).toEqual([
      "2025-01-31T00:00:00.000Z",
      "2025-03-31T00:00:00.000Z",
      "2025-04-30T00:00:00.000Z"
    ]);
    for (const row of rows) {
      expect(row).toMatchObject({
        ...relations,
        name: input.name,
        description: input.description,
        type: input.type
      });
    }
  });

  it("keeps existing amounts and dates when the total and first date match", () => {
    const { rows, relations, input } = setup();
    applyInstallmentUpdate({
      rows,
      relations,
      input: { ...input, amount: 60, transactionDate: rows[0].transactionDate }
    });
    expect(rows.map(({ amount }) => amount)).toEqual([20, 20, 20]);
    expect(rows.map(({ transactionDate }) => transactionDate)).toEqual([
      new Date("2025-01-01"),
      new Date("2025-01-01"),
      new Date("2025-01-01")
    ]);
  });

  it("rejects a total that would make one of the parcels worth zero", () => {
    const { rows, relations, input } = setup();
    expect(() =>
      applyInstallmentUpdate({
        rows,
        relations,
        input: { ...input, amount: 0.02 }
      })
    ).toThrow("Cada parcela deve valer pelo menos R$ 0,01.");
  });

  it("reports a schedule that exceeds the maximum year", () => {
    const { rows, relations, input } = setup();
    expect(() =>
      applyInstallmentUpdate({
        rows,
        relations,
        input: { ...input, transactionDate: new Date("9999-12-31") }
      })
    ).toThrow(
      new TransactionWriteError({
        kind: "badRequest",
        message: "Cronograma ultrapassa o limite de datas."
      })
    );
  });
});
