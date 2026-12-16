import { ValidationPipe } from "@nestjs/common";
import {
  FindAllTransactionsQueryParamDto,
  FindTransactionGroupParamDto
} from "./find-all.dto";

const pipe = new ValidationPipe({
  transform: true,
  transformOptions: { enableImplicitConversion: true },
  whitelist: true,
  forbidNonWhitelisted: true
});

describe("FindAllTransactionsQueryParamDto", () => {
  const sort = { sortBy: "amount", sortOrder: "ASC" };
  const date = "2025-01-31";
  const metatype = FindAllTransactionsQueryParamDto;

  it("converts numeric and date filters", async () => {
    await expect(
      pipe.transform(
        {
          ...sort,
          amount: "10.50",
          originId: "2",
          transactionDate: date,
          updatedAt: date,
          createdAt: date
        },
        { type: "query", metatype }
      )
    ).resolves.toMatchObject({
      amount: 10.5,
      originId: 2,
      transactionDate: new Date(date),
      createdAt: new Date(date),
      updatedAt: new Date(date)
    });
  });

  it("preserves absent optional filters supplied as null", async () => {
    const filters = {
      amount: null,
      originId: null,
      transactionDate: null,
      createdAt: null,
      updatedAt: null
    };
    await expect(
      pipe.transform({ ...sort, ...filters }, { type: "query", metatype })
    ).resolves.toMatchObject(filters);
  });
});

describe("FindTransactionGroupParamDto", () => {
  it("converts a valid group id", async () => {
    await expect(
      pipe.transform(
        { groupId: "1" },
        { type: "param", metatype: FindTransactionGroupParamDto }
      )
    ).resolves.toMatchObject({ groupId: 1 });
  });

  it.each(["0", "-1", "1.5", "invalid", "2147483648"])(
    "rejects an invalid group id: %s",
    async (groupId) => {
      await expect(
        pipe.transform(
          { groupId },
          { type: "param", metatype: FindTransactionGroupParamDto }
        )
      ).rejects.toThrow();
    }
  );
});
