import { ForbiddenException } from "@nestjs/common";
import {
  InstallmentRepositoryError,
  InstallmentScope,
  TransactionRepository
} from "@domain/repositories/transaction.repository";
import {
  USER_1_TRANSACTIONS_MOCK,
  USER_2_TRANSACTIONS_MOCK
} from "@test/mocks/transaction.mock";
import { USER_MOCK } from "@test/mocks/user.mock";
import { FindTransactionByIdUseCase } from "@use-cases/transaction/find-by-id/find-by-id.use-case";
import { TransactionRepositoryStub } from "@test/stubs/repositories/transaction.stub";
import { DeleteTransactionUseCase } from "./delete.use-case";

describe("DeleteTransactionUseCase", () => {
  function setupTest() {
    const transactionRepository: TransactionRepository =
      new TransactionRepositoryStub();
    const sut: DeleteTransactionUseCase = new DeleteTransactionUseCase(
      transactionRepository,
      new FindTransactionByIdUseCase(transactionRepository)
    );

    return { transactionRepository, sut };
  }

  it("should delete a transaction successfully", async () => {
    const { transactionRepository, sut } = setupTest();

    jest.spyOn(transactionRepository, "delete");
    jest
      .spyOn(transactionRepository, "findById")
      .mockResolvedValue(USER_1_TRANSACTIONS_MOCK[0]);

    const result = await sut.execute({
      userId: USER_MOCK.id,
      transactionId: USER_1_TRANSACTIONS_MOCK[0].id
    });

    testUtils.resultExpectations(result, undefined);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: transactionRepository.delete,
      calledWith: [{ transaction: USER_1_TRANSACTIONS_MOCK[0] }]
    });
  });

  const installment = { ...USER_1_TRANSACTIONS_MOCK[0], installmentGroupId: 4 };

  it("deletes the requested scope", async () => {
    const { transactionRepository, sut } = setupTest();

    const remove = jest.spyOn(transactionRepository, "deleteInstallments");
    jest
      .spyOn(transactionRepository, "findById")
      .mockResolvedValue(installment);
    await sut.execute({
      userId: USER_MOCK.id,
      transactionId: installment.id,
      scope: InstallmentScope.THIS_AND_FOLLOWING
    });
    expect(remove).toHaveBeenCalledWith({
      userId: USER_MOCK.id,
      transaction: installment,
      scope: InstallmentScope.THIS_AND_FOLLOWING
    });
  });

  it("maps a stale selection to not found", async () => {
    const { transactionRepository, sut } = setupTest();

    const error = new InstallmentRepositoryError({
      kind: "notFound",
      message: "Missing installment"
    });
    jest
      .spyOn(transactionRepository, "deleteInstallments")
      .mockRejectedValue(error);

    jest
      .spyOn(transactionRepository, "findById")
      .mockResolvedValue(installment);
    await expect(
      sut.execute({ userId: USER_MOCK.id, transactionId: installment.id })
    ).rejects.toMatchObject({
      status: 404,
      response: { message: error.message }
    });
  });

  it("propagates unexpected errors", async () => {
    const { transactionRepository, sut } = setupTest();

    const error = new Error("Database unavailable");
    jest
      .spyOn(transactionRepository, "deleteInstallments")
      .mockRejectedValue(error);
    jest
      .spyOn(transactionRepository, "findById")
      .mockResolvedValue(installment);
    await expect(
      sut.execute({ userId: USER_MOCK.id, transactionId: installment.id })
    ).rejects.toBe(error);
  });

  it("does not delete a transaction owned by another user", async () => {
    const { transactionRepository, sut } = setupTest();

    const foreign = USER_2_TRANSACTIONS_MOCK[0];

    const remove = jest.spyOn(transactionRepository, "delete");
    const removeInstallments = jest.spyOn(
      transactionRepository,
      "deleteInstallments"
    );
    jest.spyOn(transactionRepository, "findById").mockResolvedValue(foreign);

    await expect(
      sut.execute({
        userId: USER_MOCK.id,
        transactionId: foreign.id,
        scope: InstallmentScope.ALL
      })
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(remove).not.toHaveBeenCalled();
    expect(removeInstallments).not.toHaveBeenCalled();
  });
});
