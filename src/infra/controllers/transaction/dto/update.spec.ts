import { ValidationPipe } from "@nestjs/common";
import { transactionBodyValidationPipe } from "@infra/config/http-validation";
import {
  UpdateTransactionBodyDto,
  UpdateTransactionQueryDto
} from "./update.dto";

const pipe = new ValidationPipe({
  transform: true,
  transformOptions: { enableImplicitConversion: true },
  whitelist: true,
  forbidNonWhitelisted: true
});

describe("UpdateTransactionQueryDto", () => {
  it("uses the single scope and parses boolean query strings", async () => {
    await expect(
      pipe.transform(
        { changeAmount: "false", changeDate: "true" },
        { type: "query", metatype: UpdateTransactionQueryDto }
      )
    ).resolves.toMatchObject({
      scope: "SINGLE",
      changeAmount: false,
      changeDate: true
    });
  });

  it("accepts bulk updates with reversed flags", async () => {
    await expect(
      pipe.transform(
        { scope: "ALL", changeAmount: "true", changeDate: "false" },
        { type: "query", metatype: UpdateTransactionQueryDto }
      )
    ).resolves.toMatchObject({
      scope: "ALL",
      changeAmount: true,
      changeDate: false
    });
  });

  it.each([
    { scope: null },
    { scope: "FUTURE" },
    { changeAmount: "yes" },
    { changeDate: "yes" }
  ])("rejects invalid update options: %o", async (query) => {
    await expect(
      pipe.transform(query, {
        type: "query",
        metatype: UpdateTransactionQueryDto
      })
    ).rejects.toThrow();
  });
});

describe("UpdateTransactionBodyDto", () => {
  const body = {
    name: "Notebook",
    type: "EXPENSE",
    amount: 35,
    transactionDate: "2026-04-30",
    originId: 1,
    categoriesIds: [],
    subCategoriesIds: []
  };
  const metadata = {
    type: "body",
    metatype: UpdateTransactionBodyDto
  } as const;

  it("accepts transaction fields for an ordinary or installment update", async () => {
    await expect(
      transactionBodyValidationPipe.transform(body, metadata)
    ).resolves.toMatchObject({
      ...body,
      transactionDate: new Date("2026-04-30")
    });
  });

  it.each([
    { installments: { count: 3 } },
    { installmentGroupId: 1 },
    { installmentNumber: 2 },
    { idempotencyKey: "7bdb1c10-5f3a-43bd-b80e-3d37a4a41ada" }
  ])("rejects creation and server-managed fields: %o", async (fields) => {
    await expect(
      transactionBodyValidationPipe.transform({ ...body, ...fields }, metadata)
    ).rejects.toThrow();
  });
  it.each([{ transactionDate: "2026-02-30" }, { amount: 1e-7 }])(
    "rejects invalid calendar or amount fields with bad request: %o",
    async (fields) => {
      await expect(
        transactionBodyValidationPipe.transform(
          { ...body, ...fields },
          metadata
        )
      ).rejects.toMatchObject({ status: 400 });
    }
  );

  it("preserves an ISO timestamp used by the edit form", async () => {
    const transactionDate = "2026-04-30T00:00:00.000Z";
    await expect(
      transactionBodyValidationPipe.transform(
        { ...body, transactionDate },
        metadata
      )
    ).resolves.toMatchObject({ transactionDate: new Date(transactionDate) });
  });

  it("preserves a date object provided to the validation pipe", async () => {
    const transactionDate = new Date("2026-04-30");
    await expect(
      transactionBodyValidationPipe.transform(
        { ...body, transactionDate },
        metadata
      )
    ).resolves.toMatchObject({ transactionDate });
  });
});
