import {
  Transaction,
  TransactionType
} from "@domain/entities/transaction.entity";
import {
  InstallmentRepositoryError,
  InstallmentScope
} from "@domain/repositories/transaction.repository";
import { ORIGIN_MOCK } from "@test/mocks/origin.mock";
import { USER_1_CATEGORIES_MOCK } from "@test/mocks/category.mock";
import { USER_1_SUB_CATEGORIES_MOCK } from "@test/mocks/sub-category.mock";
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
  const relations = {
    origin: ORIGIN_MOCK,
    categories: USER_1_CATEGORIES_MOCK,
    subCategories: USER_1_SUB_CATEGORIES_MOCK
  };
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
  it("preserves other installments and updates both fields in single scope", () => {
    const { rows, relations, input } = setup();
    applyInstallmentUpdate({
      rows: [rows[1]],
      options: { scope: InstallmentScope.SINGLE },
      relations,
      input
    });

    expect(rows[1]).toMatchObject({
      ...relations,
      ...input,
      installmentNumber: 3
    });
    expect(rows[0].amount).toBe(20);
  });

  it("keeps each amount and date when neither bulk option is set", () => {
    const { rows, relations, input } = setup();
    applyInstallmentUpdate({
      rows,
      options: { scope: InstallmentScope.ALL },
      relations,
      input
    });

    expect(rows).toEqual(
      [1, 3, 4].map((installmentNumber) =>
        expect.objectContaining({
          ...relations,
          name: input.name,
          amount: 20,
          installmentNumber,
          transactionDate: new Date("2025-01-01")
        })
      )
    );
  });

  it("uses original installment numbers when rescheduling past a gap", () => {
    const { rows, relations, input } = setup();
    applyInstallmentUpdate({
      rows,
      options: {
        scope: InstallmentScope.ALL,
        changeAmount: true,
        changeDate: true
      },
      relations,
      input
    });
    expect(rows.map(({ amount }) => amount)).toEqual([25, 25, 25]);
    expect(
      rows.map(({ transactionDate }) => transactionDate.toISOString())
    ).toEqual([
      "2025-01-31T00:00:00.000Z",
      "2025-03-31T00:00:00.000Z",
      "2025-04-30T00:00:00.000Z"
    ]);
  });

  it("reports a schedule that exceeds the maximum year", () => {
    const { rows, relations, input } = setup();
    expect(() =>
      applyInstallmentUpdate({
        rows,
        options: { scope: InstallmentScope.ALL, changeDate: true },
        relations,
        input: { ...input, transactionDate: new Date("9999-12-31") }
      })
    ).toThrow(
      new InstallmentRepositoryError({
        kind: "badRequest",
        message: "Cronograma ultrapassa o limite de datas."
      })
    );
  });
});
