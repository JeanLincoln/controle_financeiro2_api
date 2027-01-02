import { strictBodyValidationPipe } from "@infra/config/http-validation";
import { UpdateTransactionBodyDto } from "./update.dto";

describe("UpdateTransactionBodyDto", () => {
  const body = {
    name: "Notebook",
    type: "EXPENSE",
    amount: 35,
    transactionDate: "2026-04-30",
    originId: 1,
    paymentMethodId: 101,
    categoryIds: []
  };
  const metadata = {
    type: "body",
    metatype: UpdateTransactionBodyDto
  } as const;

  it("accepts transaction fields for an ordinary or installment update", async () => {
    await expect(
      strictBodyValidationPipe.transform(body, metadata)
    ).resolves.toMatchObject({
      ...body,
      transactionDate: new Date("2026-04-30")
    });
  });

  it.each([
    { installments: { count: 3 } },
    { installmentGroupId: 1 },
    { installmentNumber: 2 },
    { scope: "SINGLE" },
    { idempotencyKey: "7bdb1c10-5f3a-43bd-b80e-3d37a4a41ada" }
  ])("rejects creation and server-managed fields: %o", async (fields) => {
    await expect(
      strictBodyValidationPipe.transform({ ...body, ...fields }, metadata)
    ).rejects.toThrow();
  });
  it.each([{ transactionDate: "2026-02-30" }, { amount: 1e-7 }])(
    "rejects invalid calendar or amount fields with bad request: %o",
    async (fields) => {
      await expect(
        strictBodyValidationPipe.transform({ ...body, ...fields }, metadata)
      ).rejects.toMatchObject({ status: 400 });
    }
  );

  it("preserves an ISO timestamp used by the edit form", async () => {
    const transactionDate = "2026-04-30T00:00:00.000Z";
    await expect(
      strictBodyValidationPipe.transform({ ...body, transactionDate }, metadata)
    ).resolves.toMatchObject({ transactionDate: new Date(transactionDate) });
  });

  it("preserves a date object provided to the validation pipe", async () => {
    const transactionDate = new Date("2026-04-30");
    await expect(
      strictBodyValidationPipe.transform({ ...body, transactionDate }, metadata)
    ).resolves.toMatchObject({ transactionDate });
  });
});
