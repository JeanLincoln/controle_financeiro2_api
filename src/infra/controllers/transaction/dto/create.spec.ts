import { strictBodyValidationPipe } from "@infra/config/http-validation";
import { CreateTransactionDto } from "./create.dto";

describe("CreateTransactionDto", () => {
  const transactionFields = {
    name: "Notebook",
    type: "EXPENSE",
    amount: 100,
    transactionDate: "2026-01-31",
    originId: 1,
    paymentMethodId: 101,
    categoriesIds: [],
    subCategoriesIds: []
  };

  const single = {
    ...transactionFields,
    idempotencyKey: "7bdb1c10-5f3a-43bd-b80e-3d37a4a41ada"
  };
  const installment = { ...single, installments: { count: 3 } };

  function validate(body: object): Promise<CreateTransactionDto> {
    return strictBodyValidationPipe.transform(body, {
      type: "body",
      metatype: CreateTransactionDto
    });
  }

  it.each([
    transactionFields,
    { ...transactionFields, installments: { count: 3 } }
  ])("rejects creation without an idempotency key: %o", async (body) => {
    await expect(validate(body)).rejects.toMatchObject({ status: 400 });
  });

  it("accepts a single transaction with an idempotency key", async () => {
    await expect(validate(single)).resolves.toMatchObject({
      ...single,
      transactionDate: new Date("2026-01-31")
    });
  });

  it("accepts the same fields for an installment creation", async () => {
    await expect(validate(installment)).resolves.toMatchObject({
      ...installment,
      transactionDate: new Date("2026-01-31")
    });
  });

  it.each([
    { installments: { count: 1 } },
    { installments: { count: 121 } },
    { installments: { count: 2.5 } },
    { installments: { count: "3" } },
    { installments: { count: 3, unknown: true } },
    { installments: {} },
    { installments: null },
    { installments: [{ count: 3 }] },
    { transactionDate: "2026-02-30" },
    { transactionDate: "2026-01-31T00:00:00.000Z" },
    { idempotencyKey: "invalid" },
    { installmentGroupId: 1 },
    { installmentNumber: 1 }
  ])("rejects invalid installment creation data: %o", async (change) => {
    await expect(validate({ ...installment, ...change })).rejects.toThrow();
  });

  it.each([{ idempotencyKey: null }, { idempotencyKey: "invalid" }])(
    "rejects an invalid key on a single transaction: %o",
    async (change) => {
      await expect(validate({ ...single, ...change })).rejects.toThrow();
    }
  );
  it.each([1e-7, 10.001])(
    "returns bad request for invalid precision: %s",
    async (amount) => {
      await expect(validate({ ...single, amount })).rejects.toMatchObject({
        status: 400
      });
    }
  );
  it.each([true, false])(
    "accepts the boolean confirmation %s",
    async (confirmDuplicate) => {
      await expect(
        validate({ ...installment, confirmDuplicate })
      ).resolves.toMatchObject({ confirmDuplicate });
    }
  );

  it.each([
    { confirmDuplicate: "false" },
    { confirmDuplicate: null },
    { confirmDuplicate: true, idempotencyKey: undefined }
  ])("rejects an invalid confirmation: %o", async (change) => {
    await expect(validate({ ...installment, ...change })).rejects.toMatchObject(
      { status: 400 }
    );
  });

  it("requires a key to confirm a single transaction", async () => {
    await expect(
      validate({ ...transactionFields, confirmDuplicate: true })
    ).rejects.toMatchObject({ status: 400 });
  });
  it.each([
    { amount: true },
    { amount: [100] },
    { transactionDate: 1769817600000 },
    { transactionDate: "02/30/2026" }
  ])("rejects malformed money or dates: %o", async (change) => {
    await expect(validate({ ...single, ...change })).rejects.toMatchObject({
      status: 400
    });
  });

  it("continues accepting a decimal string in an ordinary transaction", async () => {
    await expect(
      validate({ ...single, amount: "100.20" })
    ).resolves.toMatchObject({ amount: 100.2 });
  });
});
