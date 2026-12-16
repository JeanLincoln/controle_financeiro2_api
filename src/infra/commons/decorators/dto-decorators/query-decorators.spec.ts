import { createHttpValidationPipe } from "@infra/config/http-validation";
import { TransactionType } from "@domain/entities/transaction.entity";
import { NumberArrayValidations } from "./array-validations.decorator";
import { SortableFieldDto } from "./sort-dto.decorator";
import { TransactionTypeValidations } from "./transaction-type-validation.decorator";

class ExampleQueryDto {
  @NumberArrayValidations({})
  ids: number[];

  @TransactionTypeValidations({})
  type: TransactionType;

  @SortableFieldDto({ enumType: { name: "name" }, defaultValue: "" })
  sortBy: "name";
}

describe("query decorators", () => {
  const metatype = ExampleQueryDto;
  const query = { type: TransactionType.EXPENSE, sortBy: "name" };

  it.each([
    ["", []],
    ["2", [2]],
    [
      ["2", "3"],
      [2, 3]
    ]
  ])("normalizes %j to an ID list", async (ids, expected) => {
    await expect(
      createHttpValidationPipe().transform(
        { ...query, ids },
        { type: "query", metatype }
      )
    ).resolves.toMatchObject({ ids: expected, ...query });
  });

  it("rejects values outside the declared enums", async () => {
    await expect(
      createHttpValidationPipe().transform(
        { ids: "2", type: "OTHER", sortBy: "amount" },
        { type: "query", metatype }
      )
    ).rejects.toMatchObject({
      response: {
        message: expect.arrayContaining([
          "Type must be a valid transaction type",
          "Sort by must be a valid field name"
        ])
      }
    });
  });
});
