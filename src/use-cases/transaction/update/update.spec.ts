import { ForbiddenException } from "@nestjs/common";
import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { FindOriginByIdUseCase } from "@use-cases/origin/find-by-id/find-by-id.use-case";
import { FindTransactionByIdUseCase } from "@use-cases/transaction/find-by-id/find-by-id.use-case";
import { CategoryRepositoryStub } from "@test/stubs/repositories/category.stub";
import { OriginRepositoryStub } from "@test/stubs/repositories/origin";
import {
  TransactionWriteError,
  TransactionRepository
} from "@domain/repositories/transaction.repository";
import { USER_1_CATEGORIES_MOCK } from "@test/mocks/category.mock";
import { ORIGIN_MOCK } from "@test/mocks/origin.mock";
import {
  USER_1_TRANSACTIONS_MOCK,
  USER_2_TRANSACTIONS_MOCK
} from "@test/mocks/transaction.mock";
import { USER_MOCK } from "@test/mocks/user.mock";
import { TransactionRepositoryStub } from "@test/stubs/repositories/transaction.stub";
import { UpdateTransactionUseCase } from "./update.use-case";

describe("Update Transaction Use Case", () => {
  const relationIds = {
    originId: ORIGIN_MOCK.id,
    categoryIds: USER_1_CATEGORIES_MOCK.map(({ id }) => id)
  };

  function setupTest() {
    const transactionRepository: TransactionRepository =
      new TransactionRepositoryStub();
    const originRepository = new OriginRepositoryStub();
    const categoryRepository = new CategoryRepositoryStub();
    const findCategoryByIdUseCase = new FindCategoryByIdUseCase(
      categoryRepository
    );
    jest.spyOn(originRepository, "findById").mockResolvedValue(ORIGIN_MOCK);
    jest
      .spyOn(categoryRepository, "findByIds")
      .mockResolvedValue(USER_1_CATEGORIES_MOCK);
    const sut: UpdateTransactionUseCase = new UpdateTransactionUseCase(
      transactionRepository,
      new FindTransactionByIdUseCase(transactionRepository),
      new FindOriginByIdUseCase(originRepository),
      findCategoryByIdUseCase
    );

    function update() {
      return sut.executeInstallmentGroup({
        userId: USER_MOCK.id,
        groupId: 4,
        relationIds,
        data
      });
    }

    return { transactionRepository, sut, update };
  }

  it("should update a transaction successfully", async () => {
    const { transactionRepository, sut } = setupTest();

    jest.spyOn(transactionRepository, "update");
    jest
      .spyOn(transactionRepository, "findById")
      .mockResolvedValue(USER_1_TRANSACTIONS_MOCK[0]);

    const result = await sut.execute({
      userId: USER_MOCK.id,
      transactionId: USER_1_TRANSACTIONS_MOCK[0].id,
      relationIds,
      data: USER_1_TRANSACTIONS_MOCK[0]
    });

    testUtils.resultExpectations(result, undefined);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: transactionRepository.update,
      calledWith: [
        {
          transaction: USER_1_TRANSACTIONS_MOCK[0],
          userId: USER_MOCK.id,
          relations: {
            origin: ORIGIN_MOCK,
            categoryIds: USER_1_CATEGORIES_MOCK.map(({ id }) => id)
          },
          data: USER_1_TRANSACTIONS_MOCK[0]
        }
      ]
    });
  });

  const transaction = { ...USER_1_TRANSACTIONS_MOCK[0], installmentGroupId: 4 };
  const data = {
    ...transaction,
    amount: 20,
    transactionDate: new Date("2026-04-01")
  };

  it("does not update a transaction owned by another user", async () => {
    const { transactionRepository, sut } = setupTest();

    const foreign = USER_2_TRANSACTIONS_MOCK[0];

    const updateTransaction = jest.spyOn(transactionRepository, "update");
    const updateInstallments = jest.spyOn(
      transactionRepository,
      "updateInstallments"
    );
    jest.spyOn(transactionRepository, "findById").mockResolvedValue(foreign);

    await expect(
      sut.execute({
        userId: USER_MOCK.id,
        transactionId: foreign.id,
        relationIds,
        data
      })
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(updateTransaction).not.toHaveBeenCalled();
    expect(updateInstallments).not.toHaveBeenCalled();
  });

  it("requires the group route when the transaction is an installment", async () => {
    const { transactionRepository, sut } = setupTest();
    jest
      .spyOn(transactionRepository, "findById")
      .mockResolvedValue(transaction);
    const update = jest.spyOn(transactionRepository, "update");
    const updateGroup = jest.spyOn(transactionRepository, "updateInstallments");
    await expect(
      sut.execute({
        userId: USER_MOCK.id,
        transactionId: transaction.id,
        relationIds,
        data
      })
    ).rejects.toMatchObject({ status: 409 });
    expect(update).not.toHaveBeenCalled();
    expect(updateGroup).not.toHaveBeenCalled();
  });

  it("passes the full purchase fields and category selection to the group repository", async () => {
    const { transactionRepository, update } = setupTest();
    const updateInstallments = jest.spyOn(
      transactionRepository,
      "updateInstallments"
    );
    await update();
    expect(updateInstallments).toHaveBeenCalledWith({
      userId: USER_MOCK.id,
      groupId: 4,
      relations: {
        origin: ORIGIN_MOCK,
        categoryIds: relationIds.categoryIds
      },
      data
    });
  });

  it.each([
    { kind: "notFound", status: 404 },
    { kind: "badRequest", status: 400 }
  ] as const)(
    "maps the $kind installment error to HTTP $status",
    async ({ kind, status }) => {
      const { transactionRepository, update } = setupTest();

      const error = new TransactionWriteError({
        kind,
        message: "Installment update failed"
      });

      jest
        .spyOn(transactionRepository, "updateInstallments")
        .mockRejectedValue(error);
      await expect(update()).rejects.toMatchObject({
        status,
        response: { message: error.message }
      });
    }
  );

  it("propagates unexpected errors", async () => {
    const { transactionRepository, update } = setupTest();

    const error = new Error("Database unavailable");
    jest
      .spyOn(transactionRepository, "updateInstallments")
      .mockRejectedValue(error);
    await expect(update()).rejects.toBe(error);
  });
});
