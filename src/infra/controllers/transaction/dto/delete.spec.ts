import { ValidationPipe } from "@nestjs/common";
import { TransactionScopeQueryDto } from "./transaction.dto";

const pipe = new ValidationPipe({
  transform: true,
  transformOptions: { enableImplicitConversion: true },
  whitelist: true,
  forbidNonWhitelisted: true
});

describe("TransactionScopeQueryDto", () => {
  it("uses the single scope when the query is omitted", async () => {
    await expect(
      pipe.transform({}, { type: "query", metatype: TransactionScopeQueryDto })
    ).resolves.toMatchObject({ scope: "SINGLE" });
  });

  it.each(["SINGLE", "THIS_AND_FOLLOWING", "ALL"])(
    "accepts the %s deletion scope",
    async (scope) => {
      await expect(
        pipe.transform(
          { scope },
          { type: "query", metatype: TransactionScopeQueryDto }
        )
      ).resolves.toMatchObject({ scope });
    }
  );

  it("rejects an unknown deletion scope", async () => {
    await expect(
      pipe.transform(
        { scope: "FUTURE" },
        { type: "query", metatype: TransactionScopeQueryDto }
      )
    ).rejects.toThrow();
  });
});
